import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import type { Change, ChangesOptions, ComparedState } from "../../src/git/changes.js"
import {
  type Answers,
  ask,
  compare,
  compareFolder,
  emptyTree,
  entry,
  firstCommits,
  id,
  Ids,
  isShallow,
  lookUp,
  nestedHead,
  newFiles,
  nothing,
  repository,
  show,
  written
} from "./changes.setup.js"

const [head, parent, noFiles] = [id("a"), id("b"), id("c")]

const long = (digit: string) => digit.repeat(64)

const commit = (commitId: string): ComparedState => ({ _tag: "Commit", id: commitId })
const empty: ComparedState = { _tag: "Empty" }
const uncommitted: ComparedState = { _tag: "Uncommitted" }

/** The answers in a repository with a current commit, its parent and an edit. Each comparison finds another path. */
const usual: Answers = {
  ...repository,
  [lookUp("HEAD")]: `${head}\n`,
  [`rev-parse --verify --quiet ${head}^1`]: `${parent}\n`,
  [show(head)]: written([parent]),
  [emptyTree]: `${noFiles}\n`,
  [compareFolder(head)]: entry("M", "edited"),
  [compareFolder(noFiles)]: entry("A", "staged"),
  [compare(parent, head)]: entry("M", "committed"),
  [compare(noFiles, head)]: entry("A", "first")
}

interface Case {
  readonly title: string
  readonly options: ChangesOptions
  /** What differs from the usual answers. */
  readonly answers?: Answers
  readonly sides: readonly [ComparedState, ComparedState]
  readonly changes: readonly Change[]
}

describe("git.changes without from compares the right two sides, and names them", () => {
  const withoutCommit = { [lookUp("HEAD")]: nothing }
  const clean = { [compareFolder(head)]: "" }
  const first = { [`rev-parse --verify --quiet ${head}^1`]: nothing, [show(head)]: written([]) }
  const cut = { [`rev-parse --verify --quiet ${head}^1`]: nothing, [isShallow]: "true\n" }
  const edited: Change = { path: "edited", change: "modified" }
  const committed: Change = { path: "committed", change: "modified" }
  const cases: readonly Case[] = [
    {
      title: "without options, when there are uncommitted changes",
      options: {},
      sides: [commit(head), uncommitted],
      changes: [edited]
    },
    {
      title: "without options, when there is only a new file",
      options: {},
      answers: { ...clean, [newFiles]: "new\0" },
      sides: [commit(head), uncommitted],
      changes: [{ path: "new", change: "added" }]
    },
    {
      title: "without options, when there is only a new repository with a commit",
      options: {},
      answers: { ...clean, [newFiles]: "nested/\0", [nestedHead("nested")]: `${id("d")}\n` },
      sides: [commit(head), uncommitted],
      changes: [{ path: "nested", change: "added" }]
    },
    {
      title: "without options, when there are no uncommitted changes",
      options: {},
      answers: clean,
      sides: [commit(parent), commit(head)],
      changes: [committed]
    },
    {
      title: "without options, when there is only a new repository without a commit",
      options: {},
      answers: { ...clean, [newFiles]: "nested/\0", [nestedHead("nested")]: nothing },
      sides: [commit(parent), commit(head)],
      changes: [committed]
    },
    {
      title: "without options, when there are no uncommitted changes to the first commit",
      options: {},
      answers: { ...clean, ...first },
      sides: [empty, commit(head)],
      changes: [{ path: "first", change: "added" }]
    },
    {
      title: "without options, when a clone lacks commits, but not the parent of the current one",
      options: {},
      answers: { ...clean, ...first, [isShallow]: "true\n" },
      sides: [empty, commit(head)],
      changes: [{ path: "first", change: "added" }]
    },
    {
      title: "without options, when nothing is committed yet",
      options: {},
      answers: withoutCommit,
      sides: [empty, uncommitted],
      changes: [{ path: "staged", change: "added" }]
    },
    {
      title: "without options, when nothing is committed yet and the folder is empty",
      options: {},
      answers: { ...withoutCommit, [compareFolder(noFiles)]: "" },
      sides: [empty, uncommitted],
      changes: []
    },
    {
      title: "without options, when the repository has IDs of SHA-256",
      options: {},
      answers: {
        [lookUp("HEAD")]: `${long("a")}\n`,
        [compareFolder(long("a"))]: "",
        [`rev-parse --verify --quiet ${long("a")}^1`]: `${long("b")}\n`,
        [compare(long("b"), long("a"))]: entry("M", "committed")
      },
      sides: [commit(long("b")), commit(long("a"))],
      changes: [committed]
    },
    {
      title: "without options, when a clone lacks the parent of the current commit, which nothing needs",
      options: {},
      answers: cut,
      sides: [commit(head), uncommitted],
      changes: [edited]
    },
    {
      title: "with uncommitted set to false, when there are no uncommitted changes",
      options: { uncommitted: false },
      answers: clean,
      sides: [commit(parent), commit(head)],
      changes: [committed]
    },
    {
      title: "with uncommitted set to false, which is the same as without it",
      options: { uncommitted: false },
      sides: [commit(head), uncommitted],
      changes: [edited]
    },
    {
      title: "with uncommitted, when there are no uncommitted changes",
      options: { uncommitted: true },
      answers: clean,
      sides: [commit(head), uncommitted],
      changes: []
    },
    {
      title: "with uncommitted, when nothing is committed yet",
      options: { uncommitted: true },
      answers: withoutCommit,
      sides: [empty, uncommitted],
      changes: [{ path: "staged", change: "added" }]
    },
    {
      title: "with uncommitted, when nothing is committed yet and the folder is empty",
      options: { uncommitted: true },
      answers: { ...withoutCommit, [compareFolder(noFiles)]: "" },
      sides: [empty, uncommitted],
      changes: []
    }
  ]

  it.effect.each(cases)(
    "$title",
    ({ answers, changes, options, sides: [before, after] }) =>
      Effect.gen(function*() {
        const comparison = yield* ask({ ...usual, ...answers }, options)
        expect(comparison).toStrictEqual({ before, after, changes })
      }),
    { fails: true }
  )
})

/** What `from` can be compared with. */
const seconds = {
  commit: { options: { to: "other" }, needsCurrent: false },
  "the current commit": { options: {}, needsCurrent: true },
  "the current commit, with uncommitted set to false": { options: { uncommitted: false }, needsCurrent: true },
  // The branch point is then between `from` and the current commit.
  "the folder": { options: { uncommitted: true }, needsCurrent: false }
} as const

it.effect.prop(
  "git.changes compares from the commit that from names or the branch point, with the folder, to or the current commit",
  {
    ids: Ids.check(Schema.isBetweenLength(4, 4)),
    isEmpty: Schema.Boolean,
    mergeBase: Schema.Boolean,
    with: Schema.Literals([
      "commit",
      "the current commit",
      "the current commit, with uncommitted set to false",
      "the folder"
    ])
  },
  ({ ids, isEmpty, mergeBase, with: name }) =>
    Effect.gen(function*() {
      const [current = "", from = "", to = "", split = ""] = ids
      const { needsCurrent, options } = seconds[name]
      const second = name === "commit" ? to : current
      const before = mergeBase ? split : from
      const isNeeded = needsCurrent || (mergeBase && name === "the folder")
      const comparison = yield* ask(
        {
          ...repository,
          [lookUp("HEAD")]: isEmpty && !isNeeded ? nothing : `${current}\n`,
          [lookUp("main")]: `${from}\n`,
          [lookUp("other")]: `${to}\n`,
          [`merge-base --all ${from} ${second}`]: `${split}\n`,
          [firstCommits([from, second], [split])]: "",
          [name === "the folder" ? compareFolder(before) : compare(before, second)]: entry("A", "a")
        },
        { from: "main", mergeBase, ...options }
      )
      expect(comparison).toStrictEqual({
        before: commit(before),
        after: name === "the folder" ? uncommitted : commit(second),
        changes: [{ path: "a", change: "added" }]
      })
    }),
  { fails: true }
)

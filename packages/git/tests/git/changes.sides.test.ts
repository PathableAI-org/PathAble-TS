import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import type { ChangesOptions, ComparedState } from "../../src/git/changes.js"
import {
  type Answers,
  ask,
  compare,
  emptyTree,
  entry,
  type Files,
  firstCommits,
  type Folder,
  folderAs,
  id,
  Ids,
  lookUp,
  nothing,
  places
} from "./changes.setup.js"

const [head, other, parent] = [id("a"), id("b"), id("c")]
const [folderTree, headTree, noFiles] = [id("1"), id("2"), id("3")]

const commit = (commitId: string): ComparedState => ({ _tag: "Commit", id: commitId })
const empty: ComparedState = { _tag: "Empty" }
const uncommitted: ComparedState = { _tag: "Uncommitted" }

/** The answers in a repository with a current commit, its parent and uncommitted changes. */
const usual = (folder: Folder): Answers => ({
  ...places(folder),
  ...folderAs(folder, folderTree),
  [lookUp("HEAD")]: `${head}\n`,
  [`rev-parse ${head}^{tree}`]: `${headTree}\n`,
  [`rev-parse --verify --quiet ${head}^1`]: `${parent}\n`,
  [emptyTree]: `${noFiles}\n`
})

interface Case {
  readonly title: string
  readonly options: ChangesOptions
  /** What differs from the usual answers. */
  readonly answers?: Answers
  readonly files?: Files
  /** The IDs between which Git must be asked what differs. */
  readonly compared: readonly [string, string]
  readonly sides: readonly [ComparedState, ComparedState]
}

describe("git.changes without from asks Git what differs between the right two sides, and names them", () => {
  const withoutCommit = { [lookUp("HEAD")]: nothing }
  // The folder holds what the current commit does.
  const clean = { "-C . write-tree": `${headTree}\n` }
  const cases: readonly Case[] = [
    {
      title: "without options, when there are uncommitted changes",
      options: {},
      compared: [head, folderTree],
      sides: [commit(head), uncommitted]
    },
    {
      title: "without options, when there are no uncommitted changes",
      options: {},
      answers: clean,
      compared: [parent, head],
      sides: [commit(parent), commit(head)]
    },
    {
      title: "without options, when there are no uncommitted changes to the first commit",
      options: {},
      answers: { ...clean, [`rev-parse --verify --quiet ${head}^1`]: nothing },
      compared: [noFiles, head],
      sides: [empty, commit(head)]
    },
    {
      title: "without options, when a clone lacks commits, but not the parent of the current one",
      options: {},
      answers: { ...clean, [`rev-parse --verify --quiet ${head}^1`]: nothing },
      files: { "store/shallow": `${other}\n` },
      compared: [noFiles, head],
      sides: [empty, commit(head)]
    },
    {
      title: "without options, when nothing is committed yet",
      options: {},
      answers: withoutCommit,
      compared: [noFiles, folderTree],
      sides: [empty, uncommitted]
    },
    {
      title: "without options, when a clone lacks the parent of the current commit, which nothing needs",
      options: {},
      answers: { [`rev-parse --verify --quiet ${head}^1`]: nothing },
      files: { "store/shallow": `${head}\n` },
      compared: [head, folderTree],
      sides: [commit(head), uncommitted]
    },
    {
      title: "with uncommitted set to false, when there are no uncommitted changes",
      options: { uncommitted: false },
      answers: clean,
      compared: [parent, head],
      sides: [commit(parent), commit(head)]
    },
    {
      title: "with uncommitted set to false, which is the same as without it",
      options: { uncommitted: false },
      compared: [head, folderTree],
      sides: [commit(head), uncommitted]
    },
    {
      title: "with uncommitted, when there are no uncommitted changes",
      options: { uncommitted: true },
      answers: clean,
      compared: [head, headTree],
      sides: [commit(head), uncommitted]
    },
    {
      title: "with uncommitted, when nothing is committed yet",
      options: { uncommitted: true },
      answers: withoutCommit,
      compared: [noFiles, folderTree],
      sides: [empty, uncommitted]
    }
  ]

  it.effect.each(cases)(
    "$title",
    ({ answers, compared: [before, after], files, options, sides }) =>
      Effect.gen(function*() {
        const comparison = yield* ask(
          (folder) => ({ ...usual(folder), ...answers, [compare(before, after)]: entry("A", "a") }),
          options,
          files
        )
        expect(comparison).toStrictEqual({
          before: sides[0],
          after: sides[1],
          changes: [{ path: "a", change: "added" }]
        })
      }),
    { fails: true }
  )
})

const isSet = Schema.optional(Schema.Boolean)
const FromOptions = Schema.Union([
  Schema.Struct({ from: Schema.Literal("main"), mergeBase: isSet, uncommitted: isSet }),
  Schema.Struct({ from: Schema.Literal("main"), mergeBase: isSet, to: Schema.Literal("other") })
])

it.effect.prop(
  "git.changes compares from the commit that from names or the branch point, with the folder, to or the current commit",
  {
    ids: Ids.check(Schema.isBetweenLength(5, 5)),
    isClean: Schema.Boolean,
    isEmpty: Schema.Boolean,
    options: FromOptions
  },
  ({ ids, isClean, isEmpty, options }) =>
    Effect.gen(function*() {
      const [current = "", from = "", to = "", split = "", tree = ""] = ids
      const isFolder = "uncommitted" in options && options.uncommitted === true
      const second = "to" in options ? to : current
      // Neither of these compares with the current commit.
      const needsNoCurrent = "to" in options || (isFolder && options.mergeBase !== true)
      const comparison = yield* ask(
        (folder) => ({
          ...places(folder),
          ...folderAs(folder, tree),
          [lookUp("HEAD")]: isEmpty && needsNoCurrent ? nothing : `${current}\n`,
          [lookUp("main")]: `${from}\n`,
          [lookUp("other")]: `${to}\n`,
          [`rev-parse ${current}^{tree}`]: `${isClean ? tree : headTree}\n`,
          [`merge-base --all ${from} ${second}`]: `${split}\n`,
          [firstCommits([from, second], [split])]: "",
          [compare(options.mergeBase === true ? split : from, isFolder ? tree : second)]: entry("A", "a")
        }),
        options
      )
      expect(comparison).toStrictEqual({
        before: commit(options.mergeBase === true ? split : from),
        after: isFolder ? uncommitted : commit(second),
        changes: [{ path: "a", change: "added" }]
      })
    }),
  { fails: true }
)

import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import type { ChangesOptions, ComparedState } from "../../src/git/changes.js"
import {
  type Answers,
  ask,
  compare,
  emptyTree,
  entry,
  type Files,
  type Folder,
  folderAs,
  id,
  lookUp,
  nothing,
  places
} from "./changes.setup.js"

const [head, main, other, point, otherPoint, parent] = [
  id("a"),
  id("b"),
  id("c"),
  id("d"),
  id("f"),
  id("e")
]
const [folderTree, headTree, noFiles] = [id("1"), id("2"), id("3")]

const commit = (commitId: string): ComparedState => ({ _tag: "Commit", id: commitId })
const empty: ComparedState = { _tag: "Empty" }
const uncommitted: ComparedState = { _tag: "Uncommitted" }

/** The answers in a repository with the branches `main` and `other`, the current commit and uncommitted changes. */
const usual = (folder: Folder): Answers => ({
  ...places(folder),
  ...folderAs(folder, folderTree),
  [lookUp("HEAD")]: `${head}\n`,
  [lookUp("main")]: `${main}\n`,
  [lookUp("other")]: `${other}\n`,
  [`rev-parse ${head}^{tree}`]: `${headTree}\n`,
  [`rev-parse --verify --quiet ${head}^1`]: `${parent}\n`,
  [`merge-base --all ${main} ${head}`]: `${point}\n`,
  [`merge-base --all ${main} ${other}`]: `${otherPoint}\n`,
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

describe("git.changes asks Git what differs between the right two sides, and names them", () => {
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
      files: { ".git/shallow": `${other}\n` },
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
      files: { ".git/shallow": `${head}\n` },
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
    },
    {
      title: "with from",
      options: { from: "main" },
      compared: [main, head],
      sides: [commit(main), commit(head)]
    },
    {
      title: "with from, and the others set to false",
      options: { from: "main", mergeBase: false, uncommitted: false },
      compared: [main, head],
      sides: [commit(main), commit(head)]
    },
    {
      title: "with from, in a repository with the longer IDs of SHA-256",
      options: { from: "main" },
      answers: { [lookUp("main")]: `${"b".repeat(64)}\n`, [lookUp("HEAD")]: `${"a".repeat(64)}\n` },
      compared: ["b".repeat(64), "a".repeat(64)],
      sides: [commit("b".repeat(64)), commit("a".repeat(64))]
    },
    {
      title: "with from and uncommitted",
      options: { from: "main", uncommitted: true },
      compared: [main, folderTree],
      sides: [commit(main), uncommitted]
    },
    {
      title: "with from and uncommitted, when the current branch has no commit",
      options: { from: "main", uncommitted: true },
      answers: withoutCommit,
      compared: [main, folderTree],
      sides: [commit(main), uncommitted]
    },
    {
      title: "with from and mergeBase",
      options: { from: "main", mergeBase: true },
      compared: [point, head],
      sides: [commit(point), commit(head)]
    },
    {
      title: "with from, mergeBase and uncommitted",
      options: { from: "main", mergeBase: true, uncommitted: true },
      compared: [point, folderTree],
      sides: [commit(point), uncommitted]
    },
    {
      title: "with from and to",
      options: { from: "main", to: "other" },
      compared: [main, other],
      sides: [commit(main), commit(other)]
    },
    {
      title: "with from, to and mergeBase",
      options: { from: "main", mergeBase: true, to: "other" },
      compared: [otherPoint, other],
      sides: [commit(otherPoint), commit(other)]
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

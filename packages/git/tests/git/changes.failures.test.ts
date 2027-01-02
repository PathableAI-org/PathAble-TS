import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import {
  CommitNotFound,
  GitError,
  GitFailed,
  GitNotStarted,
  GitTimedOut,
  IncompleteHistory,
  MissingContents,
  NoSharedHistory,
  RepositoryNotFound,
  SeveralBranchPoints
} from "../../src/errors.js"
import type { ChangesOptions } from "../../src/git/changes.js"
import {
  type Answers,
  ask,
  changesWith,
  compare,
  entry,
  type Files,
  firstCommits,
  type Folder,
  folderAs,
  id,
  keyOf,
  lookUp,
  nothing,
  places,
  runWithAnswers,
  withFolder
} from "./changes.setup.js"
import { type Answer, testRun } from "./test-run.js"

const [head, main, point, other] = [id("a"), id("b"), id("c"), id("9")]
const [folderTree, headTree] = [id("1"), id("2")]
const branchPoints = `merge-base --all ${main} ${head}`
const promisor = String.raw`config --type=bool --get-regexp ^remote\..*\.promisor$`

const usual = (folder: Folder): Answers => ({
  ...places(folder),
  ...folderAs(folder, folderTree),
  [lookUp("HEAD")]: `${head}\n`,
  [lookUp("main")]: `${main}\n`,
  [branchPoints]: `${point}\n`,
  [`rev-parse ${head}^{tree}`]: `${headTree}\n`,
  [compare(main, head)]: entry("A", "a"),
  [compare(point, head)]: entry("A", "a"),
  [compare(point, folderTree)]: entry("A", "a"),
  [promisor]: nothing
})

const lines = (ids: readonly string[]) => ids.map((commit) => `${commit}\n`).join("")

/** How a call ends when Git finds no single commit for a name, or when the current branch has no commit. */
const noCommit = [
  nothing,
  // So it ends for `main@{5}`, when the branch has moved fewer times.
  { exitCode: 128, stderr: "fatal: no such ref" },
  // So it ends for a name that starts with `^`.
  { stdout: `^${head}\n` }
]

it.effect.prop(
  "git.changes fails with CommitNotFound for any name that does not lead to one commit",
  {
    answer: Schema.Literals([0, 1, 2]),
    isSecond: Schema.Boolean,
    mergeBase: Schema.Boolean,
    // Git must not read a name as an option.
    name: Schema.Union([Schema.Literals(["--output=file", "-x", "--all", ""]), Schema.String]),
    uncommitted: Schema.Boolean
  },
  ({ answer, isSecond, mergeBase, name, uncommitted }) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(ask(
        (folder) => ({ ...usual(folder), [lookUp(name)]: noCommit[answer] ?? nothing }),
        { mergeBase, ...isSecond ? { from: "main", to: name } : { from: name, uncommitted } }
      ))
      expect(error).toMatchObject({ method: "changes", reason: new CommitNotFound({ name }) })
    }),
  { fails: true }
)

it.effect.each([{ from: "main" }, { from: "main", mergeBase: true, uncommitted: true }])(
  "git.changes fails with CommitNotFound for HEAD, when %o needs it and nothing is committed yet",
  (options) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(
        ask((folder) => ({ ...usual(folder), [lookUp("HEAD")]: nothing }), options)
      )
      expect(error).toMatchObject({ method: "changes", reason: new CommitNotFound({ name: "HEAD" }) })
    }),
  { fails: true }
)

/** What `changes` may end with, where `isUnsure` says whether the clone may lack a later branch point. */
const possible = (commits: readonly [string, string], points: readonly string[], isUnsure: boolean): object[] => {
  // Of several that may still miss one, either reason is right.
  const several = points.length > 1 ? [new SeveralBranchPoints({ branchPoints: points, commits })] : []
  if (isUnsure) return [new IncompleteHistory(), ...several]
  return points.length === 0
    ? [new NoSharedHistory({ commits })]
    : points.length === 1
    ? points.map((point) => ({ _tag: "Commit", id: point }))
    : several
}

const withMergeBase = {
  "another commit": { options: { from: "main", mergeBase: true, to: "other" }, second: other },
  "the current commit": { options: { from: "main", mergeBase: true }, second: head },
  "the folder": { options: { from: "main", mergeBase: true, uncommitted: true }, second: head }
} as const

describe("git.changes with mergeBase", () => {
  it.effect.prop(
    "compares from the one branch point, and fails when there is none, or several, or a clone may lack one",
    {
      compared: Schema.Literals(["another commit", "the current commit", "the folder"]),
      count: Schema.Literals([0, 1, 2, 3]),
      // Whether the clone lacks what lies behind each commit that a later branch point could be behind.
      cutFirst: Schema.Array(Schema.Boolean),
      // Nor does it matter whether it lacks what lies behind a branch point.
      cutPoints: Schema.Boolean
    },
    ({ compared, count, cutFirst, cutPoints }) =>
      Effect.gen(function*() {
        const { options, second } = withMergeBase[compared]
        const points = [point, id("d"), id("e")].slice(0, count)
        const first = cutFirst.map((isCut, index) => ({ id: index.toString(16).padStart(40, "0"), isCut }))
        const cut = [...cutPoints ? points : [], ...first.filter(({ isCut }) => isCut).map((commit) => commit.id)]
        const seen = yield* ask(
          (folder) => ({
            ...usual(folder),
            [lookUp("other")]: `${other}\n`,
            [compare(point, other)]: entry("A", "a"),
            [`merge-base --all ${main} ${second}`]: count === 0 ? nothing : lines(points),
            [firstCommits([main, second], points)]: lines(first.map((commit) => commit.id))
          }),
          options,
          // A complete repository has no such file.
          cut.length === 0 ? {} : { "store/shallow": lines(cut) }
        ).pipe(
          Effect.map(({ before }): object => before),
          Effect.catch(({ reason }) => Effect.succeed(reason))
        )
        expect(possible([main, second], points, cutFirst.includes(true))).toContainEqual(seen)
      }),
    { fails: true }
  )

  // No later branch point can exist then, whatever the clone lacks.
  it.effect.each([{ before: main, side: "first" }, { before: head, side: "second" }])(
    "compares from the $side commit, when that is the branch point",
    ({ before }) =>
      Effect.gen(function*() {
        const comparison = yield* ask(
          (folder) => ({
            ...usual(folder),
            [branchPoints]: `${before}\n`,
            [compare(before, head)]: "",
            [firstCommits([main, head], [before])]: `${id("f")}\n`
          }),
          { from: "main", mergeBase: true },
          { "store/shallow": `${id("f")}\n` }
        )
        expect(comparison.before).toStrictEqual({ _tag: "Commit", id: before })
      }),
    { fails: true }
  )
})

it.effect.fails("git.changes fails with IncompleteHistory, when a clone lacks the parent of the current commit", () =>
  Effect.gen(function*() {
    const error = yield* Effect.flip(ask(
      (folder) => ({
        ...usual(folder),
        "-C . write-tree": `${headTree}\n`,
        [`rev-parse --verify --quiet ${head}^1`]: nothing
      }),
      {},
      { "store/shallow": `${main}\n${head}\n` }
    ))
    expect(error).toMatchObject({ method: "changes", reason: new IncompleteHistory() })
  }))

// For a name that leads to no commit, Git ends with the same exit code.
it.effect.prop(
  "git.changes fails with Git's own message, when Git refuses every command",
  [Schema.String],
  ([stderr]) =>
    Effect.gen(function*() {
      const refusal = { exitCode: 128, stderr }
      const { run } = testRun(() => Effect.succeed(refusal))
      const error = yield* Effect.flip(withFolder({}, () => changesWith(run, { from: "main" })))
      expect(error).toMatchObject({ method: "changes", reason: { _tag: "GitFailed", ...refusal } })
    }),
  { fails: true }
)

/** Whether a command that ends with this exit code gives an answer, such as that there is no such commit. */
const isAnswer = (args: readonly string[], exitCode: number) =>
  exitCode === 1
    ? ["--quiet", "merge-base", "config"].some((word) => args.includes(word))
    : exitCode === 128 && args.includes("--end-of-options")

/** Whether a command reads a folder of a commit, which a partial clone may lack. */
const readsTree = (args: readonly string[]) =>
  args.includes("diff-tree") || args.some((argument) => argument.endsWith("^{tree}"))

const unreadable = { exitCode: 128, stderr: "fatal: unable to read tree" }

/** Options and answers with which every command that `changes` knows is asked at least once. */
const everyCommand: readonly { readonly answers: Answers; readonly files: Files; readonly options: ChangesOptions }[] =
  [
    {
      answers: {
        [firstCommits([main, head], [point])]: "",
        "-C . ls-files -z -t": "S present\0",
        "-C . ls-files -z --others --exclude-standard": "nested/\0",
        "-C nested rev-parse --verify --quiet HEAD": `${id("d")}\n`,
        "-C . update-index -z --no-skip-worktree --stdin": ""
      },
      files: { "nested/.git/HEAD": "", "store/shallow": `${id("f")}\n`, present: "1" },
      options: { from: "main", mergeBase: true, uncommitted: true }
    },
    {
      answers: {
        "-C . write-tree": `${headTree}\n`,
        [`rev-parse --verify --quiet ${head}^1`]: nothing,
        "hash-object -t tree --stdin": `${id("3")}\n`,
        [compare(id("3"), head)]: entry("A", "a")
      },
      files: {},
      options: {}
    },
    {
      answers: { [compare(main, head)]: unreadable },
      files: {},
      options: { from: "main" }
    }
  ]

const everyCall = everyCommand.flatMap((asked) => [true, false].map((isPartial) => ({ ...asked, isPartial })))

it.effect.prop(
  "git.changes fails with any reason of run, whichever call fails, or MissingContents when a partial clone lacks a folder",
  { other: Schema.Union([RepositoryNotFound, GitNotStarted, GitTimedOut]), stderr: Schema.String },
  ({ other: reason, stderr }) =>
    Effect.forEach(
      everyCall,
      ({ answers, files, isPartial, options }) =>
        withFolder(files, (folder) =>
          Effect.gen(function*() {
            const git = runWithAnswers(folder, {
              ...usual(folder),
              ...answers,
              [promisor]: `remote.a.promisor ${String(isPartial)}\nremote.b.promisor false\n`
            })
            const refused = { _tag: "GitFailed", ...unreadable }
            const seen = yield* changesWith(git.run, options).pipe(
              Effect.as({ _tag: "Succeeded" }),
              Effect.catch((error) => Effect.succeed(error.reason))
            )
            const cannotCompare = isPartial ? { _tag: "MissingContents" } : refused
            expect(seen).toMatchObject(
              Object.values(answers).includes(unreadable) ? cannotCompare : { _tag: "Succeeded" }
            )

            expect(git.calls.map(({ args }) => keyOf(folder, args))).toEqual(
              expect.arrayContaining(Object.keys(answers))
            )

            /** Calls `changes` once more, where one call ends in this way. */
            const failAt = (failing: number, ending: Effect.Effect<Answer, GitError>) => {
              const { calls, run } = testRun((call) =>
                calls.length === failing + 1 ? ending : git.run(call.args, call.options)
              )
              return Effect.flip(changesWith(run, options))
            }
            for (const [failing, { args }] of [...git.calls.entries()]) {
              const failed = yield* failAt(failing, Effect.fail(new GitError({ method: "run", reason })))
              expect(failed).toStrictEqual(new GitError({ method: "changes", reason }))
              for (const exitCode of [1, 128, 129].filter((code) => !isAnswer(args, code))) {
                const ended = yield* failAt(failing, Effect.succeed({ exitCode, stderr }))
                const isMissing = isPartial && readsTree(args)
                expect(ended.method).toBe("changes")
                expect(ended.reason).toStrictEqual(
                  isMissing ? new MissingContents() : new GitFailed({ args, exitCode, stderr })
                )
              }
            }
          }))
    ),
  { arbitrary: { runs: 8 }, fails: true }
)

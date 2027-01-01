import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import {
  CommitNotFound,
  GitError,
  IncompleteHistory,
  MissingContents,
  NoSharedHistory,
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
  type Folder,
  folderAs,
  id,
  lookUp,
  nothing,
  places,
  runWithAnswers,
  withFolder
} from "./changes.setup.js"
import { testRun } from "./test-run.js"

const [head, main, point] = [id("a"), id("b"), id("c")]
const [folderTree, headTree] = [id("1"), id("2")]
const branchPoints = `merge-base --all ${main} ${head}`
/** Lists the commits without a parent that only one side has, which a later branch point could be behind. */
const firstCommits = (...points: readonly string[]) =>
  ["rev-list", "--max-parents=0", main, head, "--not", ...points].join(" ")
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
  { answer: Schema.Literals([0, 1, 2]), mergeBase: Schema.Boolean, name: Schema.String, second: Schema.Boolean },
  ({ answer, mergeBase, name, second: isSecond }) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(ask(
        (folder) => ({ ...usual(folder), [lookUp(name)]: noCommit[answer] ?? nothing }),
        { mergeBase, ...isSecond ? { from: "main", to: name } : { from: name } }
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

describe("git.changes with mergeBase", () => {
  it.effect.prop(
    "compares from the one branch point, and fails when there is none, or several, or a clone may lack one",
    {
      first: Schema.Array(Schema.Struct({ isCut: Schema.Boolean })),
      points: Schema.Literals([0, 1, 2, 3]),
      uncommitted: Schema.Boolean
    },
    ({ first, points: count, uncommitted }) =>
      Effect.gen(function*() {
        const points = ["c", "d", "e"].slice(0, count).map(id)
        const firstIds = first.map(({ isCut }, index) => ({ id: index.toString(16).padStart(40, "0"), isCut }))
        // The clone also lacks a parent that does not matter here.
        const cuts = [id("f"), ...firstIds.filter(({ isCut }) => isCut).map((commit) => commit.id)]
        const comparison = ask(
          (folder) => ({
            ...usual(folder),
            [branchPoints]: count === 0 ? nothing : points.map((point) => `${point}\n`).join(""),
            [firstCommits(...points)]: firstIds.map((commit) => `${commit.id}\n`).join("")
          }),
          { from: "main", mergeBase: true, uncommitted },
          { ".git/shallow": cuts.map((cut) => `${cut}\n`).join("") }
        )
        const seen = yield* comparison.pipe(
          Effect.map(({ before }): object => before),
          Effect.catch(({ reason }) => Effect.succeed(reason))
        )
        const commits = [main, head] as const
        const possible = [
          ...cuts.length > 1 ? [new IncompleteHistory()] : [],
          ...count === 0 && cuts.length === 1 ? [new NoSharedHistory({ commits })] : [],
          ...count === 1 && cuts.length === 1 ? [{ _tag: "Commit", id: point }] : [],
          // Of several that may still miss one, either reason is right.
          ...count > 1 ? [new SeveralBranchPoints({ branchPoints: points, commits })] : []
        ]
        expect(possible).toContainEqual(seen)
      }),
    { fails: true }
  )

  // Whatever a clone lacks, no later branch point can exist, so there is nothing more to ask.
  it.effect.each([{ side: "first", before: main }, { side: "second", before: head }])(
    "compares from the $side commit, when that is the branch point",
    ({ before }) =>
      Effect.gen(function*() {
        const comparison = yield* ask(
          (folder) => ({
            ...usual(folder),
            [branchPoints]: `${before}\n`,
            [compare(before, head)]: ""
          }),
          { from: "main", mergeBase: true },
          { ".git/shallow": `${main}\n${head}\n` }
        )
        expect(comparison.before).toStrictEqual({ _tag: "Commit", id: before })
      }),
    { fails: true }
  )

  it.effect.fails("fails with NoSharedHistory in a complete repository, without asking what it may lack", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(
        ask((folder) => ({ ...usual(folder), [branchPoints]: nothing }), { from: "main", mergeBase: true })
      )
      expect(error).toMatchObject({ method: "changes", reason: new NoSharedHistory({ commits: [main, head] }) })
    }))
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
      { ".git/shallow": `${main}\n${head}\n` }
    ))
    expect(error).toMatchObject({ method: "changes", reason: new IncompleteHistory() })
  }))

// For a name that leads to no commit, Git ends with the same exit code.
it.effect.prop(
  "git.changes fails with Git's own message, when Git refuses every command or cannot look for a branch point",
  [Schema.String, Schema.Boolean],
  ([stderr, all]) =>
    Effect.gen(function*() {
      const refusal = { exitCode: 128, stderr }
      const options = { from: "main", mergeBase: true }
      const error = yield* Effect.flip(
        all
          ? withFolder({}, () => changesWith(testRun(() => Effect.succeed(refusal)).run, options))
          : ask((folder) => ({ ...usual(folder), [branchPoints]: refusal }), options)
      )
      expect(error).toMatchObject({ method: "changes", reason: { _tag: "GitFailed", ...refusal } })
    }),
  { fails: true }
)

/** Any way that `run` can fail. Where Git ends with one of these exit codes, it can be an answer instead. */
const RunFailure = GitError.fields.reason.check(
  Schema.makeFilter((reason) => reason._tag !== "GitFailed" || ![0, 1, 128].includes(reason.exitCode ?? 2))
)

/** Options and answers with which every command that `changes` knows is asked at least once. */
const everyCommand: readonly { readonly answers: Answers; readonly files: Files; readonly options: ChangesOptions }[] =
  [
    {
      answers: {
        [firstCommits(point)]: "",
        "-C . ls-files -z -t": "S present\0",
        "-C . ls-files -z --others --exclude-standard": "nested/\0",
        "-C nested rev-parse --verify --quiet HEAD": `${id("d")}\n`,
        "-C . update-index -z --no-skip-worktree --stdin": ""
      },
      files: { ".git/shallow": `${id("f")}\n`, present: "1" },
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
      answers: { [compare(main, head)]: { exitCode: 128, stderr: "fatal: unable to read tree" } },
      files: {},
      options: { from: "main" }
    }
  ]

const everyCall = everyCommand.flatMap((asked) => [true, false].map((isPartial) => ({ ...asked, isPartial })))

it.effect.prop(
  "git.changes fails with any reason of run, whichever call fails, or MissingContents when a partial clone cannot compare",
  [RunFailure],
  ([reason]) =>
    Effect.forEach(
      everyCall,
      ({ answers, files, isPartial, options }) =>
        withFolder(files, (folder) =>
          Effect.gen(function*() {
            const git = runWithAnswers(folder, {
              ...usual(folder),
              ...answers,
              [promisor]: `remote.origin.promisor ${String(isPartial)}\n`
            })
            yield* Effect.exit(changesWith(git.run, options))
            for (const [failing, { args }] of [...git.calls.entries()]) {
              const { calls, run } = testRun((call) =>
                calls.length === failing + 1
                  ? Effect.fail(new GitError({ method: "run", reason }))
                  : git.run(call.args, call.options)
              )
              const error = yield* Effect.flip(changesWith(run, options))
              const isMissing = isPartial && reason._tag === "GitFailed" && args.includes("diff-tree")
              expect(error.method).toBe("changes")
              expect(error.reason).toStrictEqual(isMissing ? new MissingContents() : reason)
            }
          }))
    ),
  { arbitrary: { runs: 20 }, fails: true }
)

// Git has options that write files, so a name must never become one.
it.effect.prop(
  "git.changes gives Git a name only where Git cannot read it as an option",
  [Schema.Literals(["--output=file", "-x", "--all"]), Schema.Literals(["from", "to"]), Schema.Boolean],
  ([name, which, mergeBase]) =>
    withFolder({}, (folder) =>
      Effect.gen(function*() {
        const { calls, run } = runWithAnswers(folder, { ...usual(folder), [lookUp(name)]: nothing })
        yield* Effect.flip(
          changesWith(run, { mergeBase, ...which === "from" ? { from: name } : { from: "main", to: name } })
        )
        const named = calls.map(({ args }) => args).filter((args) => args.join(" ").includes(name))
        expect(named).not.toHaveLength(0)
        for (const args of named) {
          const first = args.findIndex((argument) => argument.includes(name))
          expect(args.slice(0, first)).toContain("--end-of-options")
        }
      })),
  { fails: true }
)

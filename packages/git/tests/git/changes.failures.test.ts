import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Schema } from "effect"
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

const [head, main, point, second, cut] = [id("a"), id("b"), id("c"), id("d"), id("e")]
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

const unreadableTree = { exitCode: 128, stderr: "fatal: unable to read tree" }
const timedOut = new GitError({ method: "run", reason: new GitTimedOut({ timeout: Duration.seconds(1) }) })

interface Case {
  readonly title: string
  readonly options: ChangesOptions
  /** What differs from the usual answers. */
  readonly answers: Answers
  readonly files?: Files
  readonly reason: GitError["reason"] | object
}

describe("git.changes fails", () => {
  const withoutCommit = { [lookUp("HEAD")]: nothing }
  const shallow = { ".git/shallow": `${cut}\n` }
  const bothWays = [
    { options: { from: "main", mergeBase: true }, way: "the current commit" },
    { options: { from: "main", mergeBase: true, uncommitted: true }, way: "the uncommitted changes" }
  ] as const
  const cases: readonly Case[] = [
    ...[
      { answer: nothing, how: "finds nothing" },
      // So it does for `main@{5}`, when the branch has moved fewer times.
      { answer: { exitCode: 128, stderr: "fatal: no such ref" }, how: "refuses the name" },
      // So it does for a name that starts with `^`.
      { answer: `^${head}\n`, how: "finds what to leave out" }
    ].map(({ answer, how }) => ({
      title: `with CommitNotFound, when Git ${how}`,
      options: { from: "a name" },
      answers: { [lookUp("a name")]: answer },
      reason: new CommitNotFound({ name: "a name" })
    })),
    ...[{ from: "" }, { from: "main", to: "" }].map((options) => ({
      title: `with CommitNotFound for an empty name, asked with ${JSON.stringify(options)}`,
      options,
      answers: { [lookUp("")]: nothing },
      reason: new CommitNotFound({ name: "" })
    })),
    {
      title: "with CommitNotFound for the second name",
      options: { from: "main", to: "missing" },
      answers: { [lookUp("missing")]: nothing },
      reason: new CommitNotFound({ name: "missing" })
    },
    {
      title: "with CommitNotFound for HEAD, when the current branch has no commit to compare with",
      options: { from: "main" },
      answers: withoutCommit,
      reason: new CommitNotFound({ name: "HEAD" })
    },
    {
      title: "with CommitNotFound for HEAD, when only the branch point needs it",
      options: { from: "main", mergeBase: true, uncommitted: true },
      answers: withoutCommit,
      reason: new CommitNotFound({ name: "HEAD" })
    },
    {
      title: "with IncompleteHistory, when a clone lacks the parent of the current commit",
      options: {},
      answers: { "-C . write-tree": `${headTree}\n`, [`rev-parse --verify --quiet ${head}^1`]: nothing },
      files: { ".git/shallow": `${cut}\n${head}\n` },
      reason: new IncompleteHistory()
    },
    ...bothWays.flatMap(({ options, way }) => [
      {
        title: `with NoSharedHistory, compared with ${way}`,
        options,
        answers: { [branchPoints]: nothing },
        reason: new NoSharedHistory({ commits: [main, head] })
      },
      {
        title: `with SeveralBranchPoints, compared with ${way}`,
        options,
        answers: { [branchPoints]: `${point}\n${second}\n` },
        reason: new SeveralBranchPoints({ branchPoints: [point, second], commits: [main, head] })
      },
      {
        title: `with IncompleteHistory, when a clone may lack the branch point, compared with ${way}`,
        options,
        answers: { [branchPoints]: nothing, [firstCommits()]: `${second}\n${cut}\n` },
        files: shallow,
        reason: new IncompleteHistory()
      },
      {
        title: `with IncompleteHistory, when a clone may lack a later branch point, compared with ${way}`,
        options,
        answers: { [firstCommits(point)]: `${cut}\n` },
        files: shallow,
        reason: new IncompleteHistory()
      }
    ]),
    {
      title: "with NoSharedHistory, when a clone lacks only commits of another branch",
      options: { from: "main", mergeBase: true },
      answers: { [branchPoints]: nothing, [firstCommits()]: `${second}\n` },
      files: shallow,
      reason: new NoSharedHistory({ commits: [main, head] })
    },
    {
      title: "with MissingContents, when Git cannot compare in a partial clone",
      options: { from: "main" },
      answers: { [compare(main, head)]: unreadableTree, [promisor]: "remote.origin.promisor true\n" },
      reason: new MissingContents()
    },
    {
      title: "with MissingContents, when Git cannot compare the folder in a partial clone",
      options: { from: "main", uncommitted: true },
      answers: { [compare(main, folderTree)]: unreadableTree, [promisor]: "remote.origin.promisor true\n" },
      reason: new MissingContents()
    },
    {
      title: "with GitTimedOut, when a comparison takes too long in a partial clone",
      options: { from: "main" },
      answers: { [compare(main, head)]: timedOut, [promisor]: "remote.origin.promisor true\n" },
      reason: timedOut.reason
    },
    {
      title: "with GitTimedOut, when it takes too long to find out whether the clone is partial",
      options: { from: "main" },
      answers: { [compare(main, head)]: unreadableTree, [promisor]: timedOut },
      reason: timedOut.reason
    },
    {
      title: "with Git's own message, when Git cannot look for a branch point",
      options: { from: "main", mergeBase: true },
      answers: { [branchPoints]: unreadableTree },
      reason: { _tag: "GitFailed", ...unreadableTree }
    },
    {
      title: "with Git's own message, when a setting says that the clone is not partial",
      options: { from: "main" },
      answers: { [compare(main, head)]: unreadableTree, [promisor]: "remote.origin.promisor false\n" },
      reason: { _tag: "GitFailed", ...unreadableTree }
    },
    {
      title: "with Git's own message, when Git cannot compare in any other repository",
      options: { from: "main" },
      answers: { [compare(main, head)]: unreadableTree },
      reason: { _tag: "GitFailed", ...unreadableTree }
    }
  ]

  it.effect.each(cases)("$title", ({ answers, files, options, reason }) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(ask((folder) => ({ ...usual(folder), ...answers }), options, files))
      expect(error).toMatchObject({ method: "changes", reason })
    }), { fails: true })
})

describe("git.changes trusts the branch point", () => {
  it.effect.each([
    { title: "when a clone lacks only older commits", answers: { [firstCommits(point)]: "" }, before: point },
    {
      title: "when a clone lacks only older commits, and another branch has its own first commit",
      answers: { [firstCommits(point)]: `${second}\n` },
      before: point
    },
    // Nothing that the clone lacks can change it, so there is nothing more to ask.
    { title: "when it is the first commit", answers: { [branchPoints]: `${main}\n` }, before: main },
    {
      title: "when it is the second commit",
      answers: { [branchPoints]: `${head}\n`, [compare(head, head)]: "" },
      before: head
    }
  ])("$title", ({ answers, before }) =>
    Effect.gen(function*() {
      const comparison = yield* ask(
        (folder) => ({ ...usual(folder), ...answers }),
        { from: "main", mergeBase: true },
        { ".git/shallow": `${cut}\n` }
      )
      expect(comparison.before).toStrictEqual({ _tag: "Commit", id: before })
    }), { fails: true })
})

it.effect.fails("git.changes fails with Git's own message, when Git refuses every command", () =>
  Effect.gen(function*() {
    // For a name that leads to no commit, Git ends with the same exit code.
    const refusal = { exitCode: 128, stderr: "fatal: detected dubious ownership in repository" }
    const { run } = testRun(() => Effect.succeed(refusal))
    const error = yield* Effect.flip(withFolder({}, () => changesWith(run, { from: "main" })))
    expect(error).toMatchObject({ method: "changes", reason: { _tag: "GitFailed", ...refusal } })
  }))

/** Every reason of `run`. Nothing that `changes` asks ends with this exit code, so it has no other meaning there. */
const reasons = [
  new RepositoryNotFound({ folder: "/folder" }),
  new GitNotStarted({ cause: new Error("not started"), program: "git" }),
  new GitTimedOut({ timeout: Duration.seconds(1) }),
  new GitFailed({ args: ["command"], exitCode: 77, stderr: "failed" })
]

/** Options and answers with which every command of a successful call is asked at least once. */
const everyCommand: readonly { readonly answers: Answers; readonly files: Files; readonly options: ChangesOptions }[] =
  [
    {
      answers: {
        [firstCommits(point)]: "",
        "-C . ls-files -z -t": "S present\0",
        "-C . ls-files -z --others --exclude-standard": "nested/\0",
        "-C nested rev-parse --verify --quiet HEAD": `${second}\n`,
        "-C . update-index -z --no-skip-worktree --stdin": ""
      },
      files: { ".git/shallow": `${cut}\n`, present: "1" },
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
    }
  ]

it.effect.each(everyCommand)(
  "git.changes fails with the reason of run, whichever call of run fails, with $options",
  ({ answers, files, options }) =>
    withFolder(files, (folder) =>
      Effect.gen(function*() {
        const git = runWithAnswers(folder, { ...usual(folder), ...answers })
        yield* changesWith(git.run, options)
        for (const failing of [...git.calls.keys()]) {
          for (const reason of reasons) {
            const { calls, run } = testRun((call) =>
              calls.length === failing + 1
                ? Effect.fail(new GitError({ method: "run", reason }))
                : git.run(call.args, call.options)
            )
            const error = yield* Effect.flip(changesWith(run, options))
            expect(error).toStrictEqual(new GitError({ method: "changes", reason }))
          }
        }
      })),
  { fails: true }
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

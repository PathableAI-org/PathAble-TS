import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect } from "effect"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { GitError, GitFailed, GitNotStarted, GitTimedOut, RepositoryNotFound } from "../../src/index.js"
import { changes, changesWith, combinations, withRun } from "./changes.setup.js"
import { create } from "./generated-repository.js"
import { git, inherited } from "./setup.js"
import { testRun } from "./test-run.js"

/** Every reason of `run`. Nothing that `changes` asks ends with this exit code, so it has no other meaning there. */
const reasons = [
  new RepositoryNotFound({ folder: "/folder" }),
  new GitNotStarted({ cause: new Error("not started"), program: "git" }),
  new GitTimedOut({ timeout: Duration.seconds(1) }),
  new GitFailed({ args: ["command"], exitCode: 77, stderr: "failed" })
]

const file = (content: "1" | "2") => ({ content, executable: false, kind: "file" }) as const

/**
 * A repository in which every combination of options has an answer. It holds two others, one of them without a commit,
 * because `changes` may ask more about those.
 */
const createRepository = () => {
  const { path } = create({
    clean: false,
    displaySettings: false,
    places: [
      ["a", { base: file("1"), folder: "same", main: "same", staged: "same", topic: file("2") }],
      ["é", { base: "nothing", folder: "same", main: file("1"), staged: "same", topic: "same" }],
      ["a-b", { base: "nothing", folder: file("1"), main: "same", staged: "same", topic: "same" }]
    ]
  })
  for (const name of ["nested", "nested-empty"]) {
    const nested = join(path, name)
    mkdirSync(nested)
    git(nested, "init", "--quiet")
    writeFileSync(join(nested, "file"), "1")
  }
  git(join(path, "nested"), "add", "--all")
  git(join(path, "nested"), "commit", "--quiet", "--message", "A commit")
  return path
}

describe("git.changes fails with the reason of run, whichever call of run fails, with", () => {
  it.effect.each(combinations)(
    "$title",
    ({ options }) =>
      withRun(createRepository(), (run) =>
        Effect.gen(function*() {
          const recorded = testRun((call) => run(call.args, call.options))
          yield* changesWith(recorded.run, options)
          for (const failing of recorded.calls.keys()) {
            for (const reason of reasons) {
              const { calls, run: failingRun } = testRun((call) =>
                calls.length === failing + 1
                  ? Effect.fail(new GitError({ method: "run", reason }))
                  : run(call.args, call.options)
              )
              const error = yield* Effect.flip(changesWith(failingRun, options))
              expect(error).toStrictEqual(new GitError({ method: "changes", reason }))
            }
          }
        })),
    { fails: true, timeout: 60_000 }
  )
})

// Git has options that write files, so a name must never become one.
it.effect.each([
  { name: "from", options: { from: "--a-name" } },
  { name: "from", options: { from: "--a-name", mergeBase: true, uncommitted: true } },
  { name: "to", options: { from: "HEAD", to: "--a-name" } }
])(
  "git.changes never lets Git read `$name` as an option, asked with $options",
  ({ options }) =>
    withRun(createRepository(), (run) =>
      Effect.gen(function*() {
        const { calls, run: recording } = testRun((call) => run(call.args, call.options))
        yield* Effect.flip(changesWith(recording, options))
        const asOption = calls.filter(({ args }) => {
          const end = args.indexOf("--end-of-options")
          return (end === -1 ? args : args.slice(0, end)).some((argument) => argument.includes("--a-name"))
        })
        expect(asOption).toStrictEqual([])
      })),
  { fails: true }
)

// Git ends with the same exit code for some names that lead to no commit.
it.effect.fails("git.changes fails with Git's own message, when Git refuses a repository that another person owns", () => {
  const path = createRepository()
  return inherited(
    // Git's own tests use this variable, because only an administrator can give a folder to another person.
    { env: { GIT_TEST_ASSUME_DIFFERENT_OWNER: "1" } },
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(changes(path, { from: "main" }))
      expect(reason).toMatchObject({
        _tag: "GitFailed",
        stderr: expect.stringContaining("dubious ownership") as string
      })
    })
  )
})

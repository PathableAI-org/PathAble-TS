import { beforeAll, describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Fiber, Schedule } from "effect"
import { TestClock } from "effect/testing"
import { execFileSync } from "node:child_process"
import { closeSync, constants, openSync, writeFileSync, writeSync } from "node:fs"
import { join } from "node:path"
import { GitError, type GitFailed, GitNotStarted, GitTimedOut, RepositoryNotFound } from "../../src/errors.js"
import type { GitOutput } from "../../src/git.js"
import { folder, here, inherited, outside, run, runWith, script, ways } from "./setup.js"

const missing = join(outside, "missing")
/** A file where a folder is expected. */
const file = join(outside, "file")
/** A working folder whose repository is gone, as after its main checkout was deleted. */
const orphan = folder("orphan")

beforeAll(() => {
  writeFileSync(file, "")
  writeFileSync(join(orphan, ".git"), `gitdir: ${join(missing, ".git/worktrees/orphan")}\n`)
})

describe("GitError", () => {
  it("has its reason as its cause", () => {
    const reason = new GitNotStarted({ cause: new Error("ENOENT"), program: "git" })
    expect(new GitError({ method: "run", reason }).cause).toBe(reason)
  })
})

describe("git.run fails with RepositoryNotFound", () => {
  it.effect.each([
    { args: ["status"], folder: missing, state: "that does not exist" },
    { args: ["status"], folder: file, state: "that is a file" },
    { args: ["status"], folder: outside, state: "from which Git finds no repository" },
    { args: ["status"], folder: orphan, state: "whose repository is gone" },
    // Git reports this one with another exit code and in other words.
    { args: ["diff"], folder: outside, state: "from which git diff finds no repository" }
  ])("for a folder $state", ({ args, folder: named }) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(runWith({ folder: named }, args))
      expect(error).toStrictEqual(new GitError({ method: "run", reason: new RepositoryNotFound({ folder: named }) }))
    }), { fails: true })

  it.effect.fails("and gives the current folder when none is named", () =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(runWith(undefined, ["status"]))
      expect(reason).toMatchObject({ _tag: "RepositoryNotFound", folder: outside })
    }))

  it.effect.fails("but not when the caller accepts the exit code", () =>
    Effect.gen(function*() {
      const { exitCode } = yield* runWith({ folder: outside }, ["status"], { exitCodes: [128] })
      expect(exitCode).toBe(128)
    }))

  it.effect.fails("but not for a command that needs no repository", () =>
    Effect.gen(function*() {
      const { exitCode } = yield* runWith({ folder: outside }, ["--version"])
      expect(exitCode).toBe(0)
    }))
})

describe("git.run fails with GitNotStarted", () => {
  const notExecutable = join(outside, "not-executable")

  it.effect.each([
    { program: "no-such-git", state: "is not on the search path" },
    { program: notExecutable, state: "cannot be executed" }
  ])("when the program $state", ({ program }) =>
    Effect.gen(function*() {
      writeFileSync(notExecutable, "", { mode: 0o600 })
      const error = yield* Effect.flip(runWith({ command: [program, "argument"], folder: here }, ["status"]))
      expect(error).toMatchObject({
        _tag: "GitError",
        method: "run",
        reason: { _tag: "GitNotStarted", cause: expect.anything() as unknown, program }
      })
    }), { fails: true })

  it.effect.each([
    { argument: "a".repeat(2 * 1024 * 1024), state: "is too long to start a program" },
    { argument: "a\0b", state: "holds a NUL character" }
  ])("when an argument $state", ({ argument }) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(run(["log", "--grep", argument]))
      expect(reason).toMatchObject({ _tag: "GitNotStarted", cause: expect.anything() as unknown, program: "git" })
    }), { fails: true })

  it.effect.fails("when git is not installed", () =>
    Effect.gen(function*() {
      const { reason } = yield* inherited({ env: { PATH: folder("empty") } }, Effect.flip(run(["status"])))
      expect(reason).toMatchObject({ _tag: "GitNotStarted", program: "git" })
    }))
})

describe("git.run fails with GitFailed", () => {
  it.effect.fails("when Git gives another reason with the exit code of a missing repository", () =>
    Effect.gen(function*() {
      const args = ["rev-parse", "--verify", "no-such-branch"]
      const error = yield* Effect.flip(run(args))
      const stderr = "fatal: Needed a single revision\n"
      const reason = { _tag: "GitFailed", args, exitCode: 128, stderr } satisfies Partial<GitFailed>
      expect(error).toMatchObject({ _tag: "GitError", method: "run", reason })
    }))

  it.effect.each([
    { args: ["config", "example.key"], exitCode: 1, state: "a setting is not set, in a folder without a repository" },
    { args: ["ls-remote", missing], exitCode: 128, state: "a remote is missing, in a folder without a repository" },
    { args: ["ls-remote", missing], exitCode: 128, folder: here, state: "a remote is missing, in a repository" }
  ])("when $state", ({ args, exitCode, folder: named = outside }) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(runWith({ folder: named }, args))
      expect(reason).toMatchObject({ _tag: "GitFailed", args, exitCode })
    }), { fails: true })

  it.effect.fails("without an exit code when something else ends Git", () =>
    Effect.gen(function*() {
      // The parent of the script is Git itself.
      const args = script("echo message >&2; kill -9 $PPID")
      const { reason } = yield* Effect.flip(run(args))
      expect(reason).toMatchObject({ _tag: "GitFailed", args, stderr: "message\n" })
      expect(Reflect.get(reason, "exitCode")).toBeUndefined()
    }))
})

/**
 * Starts a `run` whose Git reads a pipe that stays empty, waits until Git has opened the pipe, and gives the effect the
 * call and the end of the pipe to write to. That Git never ends by itself.
 */
const whileGitWaits = <A, E>(
  name: string,
  call: (args: readonly string[]) => Effect.Effect<GitOutput, GitError>,
  use: (fiber: Fiber.Fiber<GitOutput, GitError>, pipe: number) => Effect.Effect<A, E>
) =>
  Effect.gen(function*() {
    const path = join(folder(name), "pipe")
    execFileSync("mkfifo", [path])
    const fiber = yield* Effect.forkChild(call(["hash-object", "--no-filters", path]))
    // Opening without waiting fails as long as nobody reads the pipe.
    const opened = Effect.try(() => openSync(path, constants.O_WRONLY | constants.O_NONBLOCK)).pipe(
      Effect.retry(Schedule.spaced("10 millis")),
      TestClock.withLive
    )
    const ended = Effect.andThen(Fiber.join(fiber), Effect.die(new Error("Git ended without reading the pipe")))
    return yield* Effect.acquireUseRelease(
      Effect.raceFirst(opened, ended),
      (pipe) => use(fiber, pipe),
      (pipe) => Effect.sync(() => {
        closeSync(pipe)
      })
    )
  })

describe("git.run and the time limit", () => {
  it.effect.each(ways)(
    "fails with GitTimedOut once the limit given to $way has passed",
    ({ using, way }) =>
      whileGitWaits(
        `limit-${way}`,
        (args) => using({ timeout: "30 seconds" }, args),
        (fiber) =>
          Effect.gen(function*() {
            yield* TestClock.adjust("29 seconds")
            expect(fiber.pollUnsafe()).toBeUndefined()
            yield* TestClock.adjust("1 second")
            const error = yield* Effect.flip(Fiber.join(fiber))
            expect(error).toStrictEqual(
              new GitError({ method: "run", reason: new GitTimedOut({ timeout: Duration.seconds(30) }) })
            )
          })
      ),
    { fails: true }
  )

  it.effect.fails("waits as long as Git takes when there is no limit", () =>
    Effect.gen(function*() {
      const fiber = yield* whileGitWaits(
        "no-limit",
        (args) => runWith(undefined, args),
        (waiting) => Effect.as(TestClock.adjust("365 days"), waiting)
      )
      // The pipe is closed now, so Git has read all of it.
      expect((yield* Fiber.join(fiber)).exitCode).toBe(0)
    }))
})

describe("git.run stops Git", () => {
  const ends = [
    { end: () => Effect.void, settings: { timeout: "1 second" }, when: "once the limit has passed" },
    {
      end: (fiber: Fiber.Fiber<GitOutput, GitError>) => Effect.forkChild(Fiber.interrupt(fiber)),
      settings: {},
      when: "when the caller interrupts it"
    }
  ] as const
  /** Writing to the pipe fails only when Git, its one reader, is gone. */
  const expectNoReader = (pipe: number) =>
    Effect.gen(function*() {
      const error = yield* Effect.try(() => writeSync(pipe, "\n")).pipe(
        Effect.repeat(Schedule.spaced("10 millis")),
        Effect.timeout("3 seconds"),
        Effect.flip
      )
      expect(error).toMatchObject({ cause: { code: "EPIPE" } })
    })

  it.effect.each(ends)("$when", ({ end, settings, when }) =>
    whileGitWaits(
      `asked ${when}`,
      (args) => TestClock.withLive(runWith(settings, args)),
      (fiber, pipe) =>
        Effect.gen(function*() {
          yield* end(fiber)
          yield* Fiber.await(fiber)
          yield* expectNoReader(pipe)
        }).pipe(TestClock.withLive)
    ), { fails: true })

  it.effect.each(ends)("by force 5 seconds after asking, $when", ({ end, settings, when }) =>
    whileGitWaits(
      `forced ${when}`,
      // The shell becomes Git, which goes on ignoring the request to stop.
      (args) =>
        TestClock.withLive(
          runWith({ ...settings, command: ["sh", "-c", "trap '' TERM; exec git \"$@\"", "sh"] }, args)
        ),
      (fiber, pipe) =>
        Effect.gen(function*() {
          yield* end(fiber)
          const [waited] = yield* Effect.timed(Fiber.await(fiber))
          expect(Duration.toSeconds(waited)).toBeGreaterThan(4)
          expect(Duration.toSeconds(waited)).toBeLessThan(8)
          yield* expectNoReader(pipe)
        }).pipe(TestClock.withLive)
    ), { fails: true, timeout: 20_000 })
})

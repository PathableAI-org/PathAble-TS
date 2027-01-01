import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Fiber, Schedule } from "effect"
import { TestClock } from "effect/testing"
import { execFileSync } from "node:child_process"
import { closeSync, constants, openSync, writeSync } from "node:fs"
import { join } from "node:path"
import { GitError, type GitOutput, GitTimedOut } from "../../src/index.js"
import { call, folder, layer, runWith, ways } from "./setup.js"

/**
 * Starts a `run` whose Git reads a pipe that stays empty, waits until Git has opened the pipe, and gives the effect the
 * call and the end of the pipe to write to. That Git never ends by itself.
 */
const whileGitWaits = <A, E, R>(
  name: string,
  start: (args: readonly string[]) => Effect.Effect<GitOutput, GitError, R>,
  use: (fiber: Fiber.Fiber<GitOutput, GitError>, pipe: number) => Effect.Effect<A, E>
) =>
  Effect.gen(function*() {
    const path = join(folder(name), "pipe")
    execFileSync("mkfifo", [path])
    const fiber = yield* Effect.forkChild(start(["hash-object", "--no-filters", path]))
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
      )
  )

  it.effect("waits as long as Git takes when there is no limit", () =>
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

  // Each service stays open until the test has seen Git end, as in a program that builds it once.
  it.effect.each(ends)("$when", ({ end, settings, when }) =>
    whileGitWaits(
      `asked ${when}`,
      (args) => TestClock.withLive(call(args)),
      (fiber, pipe) =>
        Effect.gen(function*() {
          yield* end(fiber)
          yield* Fiber.await(fiber)
          yield* expectNoReader(pipe)
        }).pipe(TestClock.withLive)
    ).pipe(Effect.provide(layer(settings))))

  it.effect.each(ends)("by force 5 seconds after asking, $when", ({ end, settings, when }) =>
    whileGitWaits(
      `forced ${when}`,
      // The shell becomes Git, which goes on ignoring the request to stop.
      (args) => TestClock.withLive(call(args)),
      (fiber, pipe) =>
        Effect.gen(function*() {
          yield* end(fiber)
          const [waited] = yield* Effect.timed(Fiber.await(fiber))
          expect(Duration.toSeconds(waited)).toBeGreaterThan(4)
          expect(Duration.toSeconds(waited)).toBeLessThan(8)
          yield* expectNoReader(pipe)
        }).pipe(TestClock.withLive)
    ).pipe(
      Effect.provide(layer({ ...settings, command: ["sh", "-c", "trap '' TERM; exec git \"$@\"", "sh"] }))
    ), { timeout: 20_000 })
})

import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { runCli, runCliUnwritable } from "./run-cli.js"

/** The requests that the executable answers. */
const answered = [
  { request: "version", args: ["version"] },
  { request: "--version", args: ["--version"] },
  { request: "--help", args: ["--help"] },
  { request: "--completions", args: ["--completions", "bash"] }
]

it.effect.each(answered)("GIT-CLI-001.5: $request succeeds", ({ args }) =>
  Effect.gen(function*() {
    const { succeeded } = yield* runCli(...args)
    expect(succeeded).toBe(true)
  }))

it.effect("GIT-CLI-001.4: the output of version contains the version", () =>
  Effect.gen(function*() {
    const { stdout } = yield* runCli("version")
    expect(stdout).toContain("1.2.3")
  }))

it.effect.each([
  { request: "an unknown command", args: ["nope"], reason: "nope" },
  // Nothing in a claim says what the reason for this one holds.
  { request: "no command", args: [], reason: /\S/ }
])(
  "GIT-CLI-001.6, GIT-CLI-001.7, GIT-CLI-001.8: $request fails and says why on standard error only",
  ({ args, reason }) =>
    Effect.gen(function*() {
      const { stderr, stdout, succeeded } = yield* runCli(...args)
      expect({ stdout, succeeded }).toEqual({ stdout: "", succeeded: false })
      expect(stderr).toMatch(reason)
    })
)

it.effect.each(answered)(
  "GIT-CLI-001.6, GIT-CLI-001.7, GIT-CLI-001.8: $request whose answer cannot be written fails and says why on standard error only",
  ({ args }) =>
    Effect.gen(function*() {
      const { stderr, stdout, succeeded } = yield* runCliUnwritable("no room for it", ...args)
      expect({ stdout, succeeded }).toEqual({ stdout: "", succeeded: false })
      expect(stderr).toContain("no room for it")
    })
)

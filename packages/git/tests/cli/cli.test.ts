import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { runCli } from "./run-cli.js"

it.effect.fails("GIT-CLI-001.5: version succeeds", () =>
  Effect.gen(function*() {
    const { succeeded } = yield* runCli("version")
    expect(succeeded).toBe(true)
  }))

it.effect.fails("GIT-CLI-001.4: the output of version contains the version", () =>
  Effect.gen(function*() {
    const { stdout } = yield* runCli("version")
    expect(stdout).toContain("1.2.3")
  }))

it.effect.each([
  { request: "an unknown command", args: ["nope"], reason: "nope" },
  { request: "an unknown option", args: ["--not-an-option"], reason: "--not-an-option" },
  // Nothing in a claim says what the reason for this one holds.
  { request: "no command", args: [], reason: /\S/ },
  { request: "version, which is not implemented", args: ["version"], reason: "version" }
])(
  "GIT-CLI-001.6, GIT-CLI-001.7, GIT-CLI-001.8: $request fails and says why on standard error only",
  ({ args, reason }) =>
    Effect.gen(function*() {
      const { stderr, stdout, succeeded } = yield* runCli(...args)
      expect({ stdout, succeeded }).toEqual({ stdout: "", succeeded: false })
      expect(stderr).toMatch(reason)
    })
)

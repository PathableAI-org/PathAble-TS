import { describe, expect, it } from "@effect/vitest"
import { Deferred, Effect } from "effect"
import { currentSettings, Overrides, type Settings, withSettings } from "../src/internal/settings.js"

// Every Git call will take its settings from here, so a mistake would run Git in the wrong folder or the wrong program.

const outer = {
  folder: "/outer",
  command: ["docker", "exec", "box", "git"],
  timeout: "30 seconds",
  env: { A: "1", B: "2" }
} as const satisfies Settings

/** What each override makes of `outer`, whether that is an outer override or the base settings. */
const overrides: readonly { name: string; override: Settings; expected: Settings }[] = [
  { name: "folder", override: { folder: "/inner" }, expected: { ...outer, folder: "/inner" } },
  { name: "command, as a whole", override: { command: ["other"] }, expected: { ...outer, command: ["other"] } },
  { name: "timeout", override: { timeout: "5 minutes" }, expected: { ...outer, timeout: "5 minutes" } },
  {
    name: "env, one variable at a time",
    override: { env: { B: "3", C: "4" } },
    expected: { ...outer, env: { A: "1", B: "3", C: "4" } }
  },
  // The variable stays in `env`, because without it Git would inherit the one of the process.
  {
    name: "env, removing a variable",
    override: { env: { A: undefined } },
    expected: { ...outer, env: { A: undefined, B: "2" } }
  },
  { name: "nothing, when env is undefined", override: { env: undefined }, expected: outer }
]

const reset: Settings = { folder: undefined, command: undefined, timeout: undefined }

describe("withSettings", () => {
  it.effect.fails("overrides settings for the effect it is piped to", () =>
    Effect.gen(function*() {
      expect(yield* Overrides.pipe(withSettings(outer))).toStrictEqual(outer)
    }))

  it.effect.fails("overrides settings for the effect it is called with", () =>
    Effect.gen(function*() {
      expect(yield* withSettings(Overrides, outer)).toStrictEqual(outer)
    }))

  it.effect.each(overrides)(
    "inside another override, overrides $name",
    ({ expected, override }) =>
      Effect.gen(function*() {
        const seen = yield* Overrides.pipe(withSettings(override), withSettings(outer))
        expect(seen).toStrictEqual(expected)
      }),
    { fails: true }
  )

  // An override that dropped these fields would let the base settings through.
  it.effect.fails("inside another override, keeps the fields that go back to their default", () =>
    Effect.gen(function*() {
      const seen = yield* Overrides.pipe(withSettings(reset), withSettings(outer))
      expect(seen).toStrictEqual({ ...outer, ...reset })
    }))

  it.effect.fails("stops overriding after the effect it wraps", () =>
    Effect.gen(function*() {
      const inner = Overrides.pipe(withSettings({ folder: "/inner", env: { C: "4" } }))
      const seen = yield* Effect.andThen(inner, Overrides).pipe(withSettings(outer))
      expect(seen).toStrictEqual(outer)
    }))

  it.effect.fails("does not affect an effect that runs at the same time", () =>
    Effect.gen(function*() {
      const secondStarted = yield* Deferred.make<undefined>()
      const firstRead = yield* Deferred.make<undefined>()
      const first = Effect.gen(function*() {
        yield* Deferred.await(secondStarted)
        const { folder } = yield* Overrides
        yield* Deferred.succeed(firstRead, undefined)
        return folder
      })
      const second = Effect.gen(function*() {
        yield* Deferred.succeed(secondStarted, undefined)
        yield* Deferred.await(firstRead)
        return (yield* Overrides).folder
      })
      const seen = yield* Effect.all(
        [first.pipe(withSettings({ folder: "/first" })), second.pipe(withSettings({ folder: "/second" }))],
        { concurrency: "unbounded" }
      )
      expect(seen).toEqual(["/first", "/second"])
    }))
})

describe("currentSettings", () => {
  const defaults = { folder: undefined, command: ["git"], timeout: undefined, env: {} }

  it.effect.fails("gives the defaults when nothing is set", () =>
    Effect.gen(function*() {
      expect(yield* currentSettings({})).toStrictEqual(defaults)
    }))

  it.effect.fails("gives the base settings when nothing overrides them", () =>
    Effect.gen(function*() {
      expect(yield* currentSettings(outer)).toStrictEqual(outer)
    }))

  it.effect.fails("puts an override over the defaults when there are no base settings", () =>
    Effect.gen(function*() {
      expect(yield* currentSettings({}).pipe(withSettings(outer))).toStrictEqual(outer)
    }))

  it.effect.each(overrides)(
    "puts an override over the base settings: $name",
    ({ expected, override }) =>
      Effect.gen(function*() {
        expect(yield* currentSettings(outer).pipe(withSettings(override))).toStrictEqual(expected)
      }),
    { fails: true }
  )

  it.effect.fails("gives the default, not the base setting, of a field that an override sets to undefined", () =>
    Effect.gen(function*() {
      const seen = yield* currentSettings(outer).pipe(withSettings(reset))
      expect(seen).toStrictEqual({ ...defaults, env: outer.env })
    }))
})

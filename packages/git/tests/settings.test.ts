import { describe, expect, it } from "@effect/vitest"
import { Deferred, Effect } from "effect"
import { currentSettings, type Settings, SettingsOverrides, withSettings } from "../src/settings.js"

// Every Git call will take its settings from here, so a mistake would run Git in the wrong folder or the wrong program.

const outer = {
  folder: "/outer",
  command: ["docker", "exec", "box", "git"],
  timeout: "30 seconds",
  env: { A: "1", B: "2" }
} as const satisfies Settings

/** What each override makes of `outer`, whether that is an outer override or the base settings. */
const overrides: readonly { name: string; override: Settings; expected: Settings }[] = [
  { name: "folder", override: { folder: "inner" }, expected: { ...outer, folder: "inner" } },
  { name: "command, as a whole", override: { command: ["other"] }, expected: { ...outer, command: ["other"] } },
  { name: "timeout", override: { timeout: "5 minutes" }, expected: { ...outer, timeout: "5 minutes" } },
  {
    name: "env, one variable at a time",
    override: { env: { B: "3", C: "4" } },
    expected: { ...outer, env: { A: "1", B: "3", C: "4" } }
  },
  // The variables stay in `env`, because without them Git would inherit the ones of the process.
  {
    name: "env, removing variables",
    override: { env: { A: undefined, C: undefined } },
    expected: { ...outer, env: { A: undefined, B: "2", C: undefined } }
  },
  { name: "nothing, when env is undefined", override: { env: undefined }, expected: outer }
]

const reset: Settings = { folder: undefined, command: undefined, timeout: undefined }

describe("withSettings", () => {
  it.effect.fails("overrides settings for the effect it is piped to", () =>
    Effect.gen(function*() {
      expect(yield* SettingsOverrides.pipe(withSettings(outer))).toStrictEqual(outer)
    }))

  it.effect.fails("overrides settings for the effect it is called with", () =>
    Effect.gen(function*() {
      expect(yield* withSettings(SettingsOverrides, outer)).toStrictEqual(outer)
    }))

  it.effect.each(overrides)(
    "inside another override, overrides $name",
    ({ expected, override }) =>
      Effect.gen(function*() {
        const seen = yield* SettingsOverrides.pipe(withSettings(override), withSettings(outer))
        expect(seen).toStrictEqual(expected)
      }),
    { fails: true }
  )

  // An override that dropped these fields would let the base settings through.
  it.effect.fails("inside another override, keeps the fields that go back to their default", () =>
    Effect.gen(function*() {
      const seen = yield* withSettings(withSettings(SettingsOverrides, reset), outer)
      expect(seen).toStrictEqual({ ...outer, ...reset })
    }))

  it.effect.each([
    { outcome: "succeeds", wrapped: Effect.void },
    { outcome: "fails", wrapped: Effect.fail("wrapped") }
  ])("stops overriding after an effect that $outcome", ({ wrapped }) =>
    Effect.gen(function*() {
      const inner = wrapped.pipe(withSettings({ folder: "/inner", env: { B: "2" } }), Effect.ignore)
      const seen = yield* Effect.andThen(inner, SettingsOverrides).pipe(withSettings({ env: { A: "1" } }))
      expect(seen).toStrictEqual({ env: { A: "1" } })
    }), { fails: true })

  it.effect.fails("does not affect an effect that runs at the same time", () =>
    Effect.gen(function*() {
      const base = { env: { A: "1" } }
      const secondStarted = yield* Deferred.make<undefined>()
      const firstRead = yield* Deferred.make<undefined>()
      const first = Effect.gen(function*() {
        yield* Deferred.await(secondStarted)
        const { env } = yield* currentSettings(base)
        yield* Deferred.succeed(firstRead, undefined)
        return env
      })
      const second = Effect.gen(function*() {
        yield* Deferred.succeed(secondStarted, undefined)
        yield* Deferred.await(firstRead)
        return (yield* currentSettings(base)).env
      })
      // Both effects share the base settings and the outer override, so a change made in place would show here.
      const seen = yield* Effect.all(
        [first.pipe(withSettings({ env: { C: "first" } })), second.pipe(withSettings({ env: { D: "second" } }))],
        { concurrency: "unbounded" }
      ).pipe(withSettings({ env: { B: "2" } }))
      expect(seen).toStrictEqual([{ A: "1", B: "2", C: "first" }, { A: "1", B: "2", D: "second" }])
    }))
})

describe("currentSettings", () => {
  const defaults = { folder: undefined, command: ["git"], timeout: undefined, env: {} }

  it.effect.each([
    { base: {}, state: "left out" },
    { base: { ...reset, env: undefined }, state: "undefined" }
  ])("gives the defaults of base settings that are $state", ({ base }) =>
    Effect.gen(function*() {
      expect(yield* currentSettings(base)).toStrictEqual(defaults)
    }), { fails: true })

  it.effect.fails("gives the base settings when nothing overrides them", () =>
    Effect.gen(function*() {
      expect(yield* currentSettings(outer)).toStrictEqual(outer)
    }))

  it.effect.fails("leaves the base settings as they were", () =>
    Effect.gen(function*() {
      const base = { env: { A: "1" } }
      yield* currentSettings(base).pipe(withSettings({ folder: "/inner", env: { B: "2" } }))
      expect(base).toStrictEqual({ env: { A: "1" } })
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

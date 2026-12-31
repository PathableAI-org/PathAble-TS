import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import { Deferred, Effect, Schema, Struct } from "effect"
import { currentSettings, type Settings, SettingsOverrides, SettingsSchema, withSettings } from "../src/settings.js"

// Every Git call will take its settings from here, so a mistake would run Git in the wrong folder or the wrong program.

const example: Settings = {
  folder: "/a",
  command: ["docker", "exec", "box", "git"],
  timeout: "30 seconds",
  env: { A: "1" }
}

const defaults = { folder: undefined, command: ["git"], timeout: undefined, env: {} }

describe("withSettings", () => {
  it.effect.fails("overrides settings for the effect it is piped to", () =>
    Effect.gen(function*() {
      expect(yield* SettingsOverrides.pipe(withSettings(example))).toStrictEqual(example)
    }))

  it.effect.fails("overrides settings for the effect it is called with", () =>
    Effect.gen(function*() {
      expect(yield* withSettings(SettingsOverrides, example)).toStrictEqual(example)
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

  it.effect.fails("does not affect the base settings, or an effect that runs at the same time", () =>
    Effect.gen(function*() {
      const base = { env: { A: "1" } }
      const secondStarted = yield* Deferred.make<undefined>()
      const firstRead = yield* Deferred.make<undefined>()
      const first = Effect.gen(function*() {
        yield* Deferred.await(secondStarted)
        const current = yield* currentSettings(base)
        yield* Deferred.succeed(firstRead, undefined)
        return current
      })
      const second = Effect.gen(function*() {
        yield* Deferred.succeed(secondStarted, undefined)
        yield* Deferred.await(firstRead)
        return yield* currentSettings(base)
      })
      // Both effects share the base settings and the outer override, so a change made in place would show here.
      const seen = yield* Effect.all(
        [
          first.pipe(withSettings({ folder: "/first", env: { C: "first" } })),
          second.pipe(withSettings({ env: { D: "second" } }))
        ],
        { concurrency: "unbounded" }
      ).pipe(withSettings({ env: { B: "2" } }))
      expect(seen).toStrictEqual([
        { ...defaults, folder: "/first", env: { A: "1", B: "2", C: "first" } },
        { ...defaults, env: { A: "1", B: "2", D: "second" } }
      ])
    }))
})

describe("currentSettings", () => {
  it.effect.fails("gives the defaults when nothing is set", () =>
    Effect.gen(function*() {
      expect(yield* currentSettings({})).toStrictEqual(defaults)
    }))

  // The names in the test below are arbitrary, so its settings seldom share one.
  it.effect.fails("gives a variable that several settings define from the innermost, which may remove it", () =>
    Effect.gen(function*() {
      const { env } = yield* currentSettings({ env: { A: "base", B: "base", C: "base", D: "base" } }).pipe(
        withSettings({ env: { A: "inner", B: undefined } }),
        withSettings({ env: { A: "outer", B: "outer", C: "outer", D: undefined } })
      )
      expect(env).toStrictEqual({ A: "inner", B: undefined, C: "outer", D: undefined })
    }))

  // A field that is `undefined` is defined, and goes back to its default. An `env` that is `undefined` changes nothing.
  it.effect.prop(
    "gives each field, and each variable, from the innermost settings that define it, at any depth",
    [Schema.NonEmptyArray(SettingsSchema)],
    ([settings]) => {
      const [base, ...overrides] = settings
      const innermost = Effect.gen(function*() {
        const current = yield* currentSettings(base)
        for (const field of Struct.keys(SettingsSchema.fields)) {
          if (field === "env") {
            // The last entry with a name wins, which is the innermost one. One that is `undefined` stays, because Git would
            // otherwise inherit the variable from the process.
            const variables = Object.fromEntries(settings.flatMap(({ env = {} }) => Object.entries(env)))
            // Copied, because some generated objects have no prototype, which `toStrictEqual` would refuse.
            expect({ ...current.env }).toStrictEqual(variables)
          } else {
            const defining = [...settings].reverse().find((candidate) => field in candidate)
            expect(current[field]).toStrictEqual(defining?.[field] ?? defaults[field])
          }
        }
      })
      return overrides.reduceRight((effect, override) => withSettings(effect, override), innermost)
    },
    { fails: true }
  )
})

describe("SettingsSchema", () => {
  it("gives a value that can be used as settings", () => {
    expectTypeOf<typeof SettingsSchema.Type>().toExtend<Settings>()
  })
})

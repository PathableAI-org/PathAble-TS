import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Deferred, Effect, Schema } from "effect"
import { currentSettings, type Settings, SettingsOverrides, withSettings } from "../src/settings.js"

// Every Git call will take its settings from here, so a mistake would run Git in the wrong folder or the wrong program.

const variables = ["A", "B", "C"] as const

const SettingsSchema = Schema.Struct({
  folder: Schema.optional(Schema.String),
  command: Schema.optional(Schema.NonEmptyArray(Schema.String)),
  timeout: Schema.optional(Schema.Int),
  // Few names, so that several settings often have the same one.
  env: Schema.optional(Schema.Struct({
    A: Schema.optional(Schema.String),
    B: Schema.optional(Schema.String),
    C: Schema.optional(Schema.String)
  }))
})

/** Any settings. Each field and variable may be left out, or be `undefined`, which are not the same. */
const anySettings = Arbitrary.schema(SettingsSchema).pipe(
  // Some generated objects have no prototype, and `toStrictEqual` would refuse an `env` that is passed on as it is.
  Arbitrary.map((settings) => structuredClone(settings))
)

/**
 * Takes each name from the last object that has it, also when its value there is `undefined`. That value has to stay: if
 * it were dropped, the base settings would show through, or Git would inherit the variable from the process.
 */
const select = (objects: readonly object[], names: readonly string[]) =>
  Object.fromEntries(names.flatMap((name) => {
    const last = [...objects].reverse().find((object) => Object.hasOwn(object, name))
    return last === undefined ? [] : [[name, Reflect.get(last, name)]]
  }))

/**
 * What settings make together, the outermost first. A field that is `undefined` counts as set, so it goes back to its
 * default, and a variable that is `undefined` is removed. An `env` that is itself `undefined` changes nothing.
 */
const combined = (settings: readonly Settings[]): Readonly<Record<string, unknown>> => ({
  ...select(settings, ["folder", "command", "timeout"]),
  env: select(settings.map(({ env = {} }) => env), variables)
})

/** Reads before, inside and after each override, where each override is inside the one before it. */
const readAtEveryDepth = <A>(
  read: Effect.Effect<A>,
  [override, ...deeper]: readonly Settings[]
): Effect.Effect<readonly A[]> =>
  Effect.gen(function*() {
    const before = yield* read
    if (override === undefined) return [before]
    const inside = yield* withSettings(readAtEveryDepth(read, deeper), override)
    return [before, ...inside, yield* read]
  })

/** What `readAtEveryDepth` has to read, given what the overrides down to one depth make. */
const expectedAtEveryDepth = (overrides: readonly Settings[], expected: (outer: readonly Settings[]) => unknown) => {
  const around = overrides.map((_, depth) => expected(overrides.slice(0, depth)))
  return [...around, expected(overrides), ...[...around].reverse()]
}

const example: Settings = {
  folder: "/a",
  command: ["docker", "exec", "box", "git"],
  timeout: "30 seconds",
  env: { A: "1" }
}

describe("withSettings", () => {
  it.effect.fails("overrides settings for the effect it is piped to", () =>
    Effect.gen(function*() {
      expect(yield* SettingsOverrides.pipe(withSettings(example))).toStrictEqual(example)
    }))

  it.effect.fails("overrides settings for the effect it is called with", () =>
    Effect.gen(function*() {
      expect(yield* withSettings(SettingsOverrides, example)).toStrictEqual(example)
    }))

  it.effect.prop(
    "takes each field and variable from the innermost override that has it, at any depth",
    { overrides: Arbitrary.array(anySettings) },
    ({ overrides }) =>
      Effect.gen(function*() {
        const expected = expectedAtEveryDepth(overrides, combined)
        const read = Effect.map(SettingsOverrides, ({ env = {}, ...fields }) => ({ ...fields, env }))
        expect(yield* readAtEveryDepth(read, overrides)).toStrictEqual(expected)
      }),
    { fails: true }
  )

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

  it.effect.fails("gives the defaults when nothing is set", () =>
    Effect.gen(function*() {
      expect(yield* currentSettings({})).toStrictEqual(defaults)
    }))

  it.effect.prop(
    "takes each field and variable from the innermost override that has it, then the base settings, then the defaults",
    { base: anySettings, overrides: Arbitrary.array(anySettings) },
    ({ base, overrides }) =>
      Effect.gen(function*() {
        const expected = expectedAtEveryDepth(overrides, (outer) => {
          const { command = defaults.command, ...rest } = combined([base, ...outer])
          return { ...defaults, ...rest, command }
        })
        expect(yield* readAtEveryDepth(currentSettings(base), overrides)).toStrictEqual(expected)
      }),
    { fails: true }
  )
})

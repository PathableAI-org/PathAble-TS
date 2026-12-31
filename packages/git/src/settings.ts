import { Context, type Duration, Effect, Schema } from "effect"
import { dual } from "effect/Function"

/**
 * How Git is started. The same type sets the settings of a whole program and overrides them for one effect. A field that
 * is left out changes nothing, and one that is `undefined` goes back to its default, except for `env`.
 */
export interface Settings {
  /** The folder that Git starts in. By default, the current folder. */
  readonly folder?: string | undefined
  /** The Git program, with any arguments that go before Git's own. By default, `git` without arguments. */
  readonly command?: readonly [program: string, ...args: readonly string[]] | undefined
  /** How long Git may take. By default, there is no limit. */
  readonly timeout?: Duration.Input | undefined
  /**
   * Changes to the environment of the process, made one variable at a time. A variable that is `undefined` is removed
   * from it. An `env` that is `undefined` changes nothing.
   */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
}

/** The shape of {@link Settings}. Its `timeout` is always a `Duration`, where `Settings` also takes one written as text. */
export const SettingsSchema = Schema.Struct({
  folder: Schema.optional(Schema.String),
  command: Schema.optional(Schema.NonEmptyArray(Schema.String)),
  timeout: Schema.optional(Schema.Duration),
  env: Schema.optional(Schema.Record(Schema.String, Schema.UndefinedOr(Schema.String)))
})

/** Settings with the defaults filled in. An undefined `folder` is the current folder, and an undefined `timeout` no limit. */
export interface FullSettings {
  readonly folder: string | undefined
  readonly command: readonly [program: string, ...args: readonly string[]]
  readonly timeout: Duration.Input | undefined
  readonly env: Readonly<Record<string, string | undefined>>
}

/** What every {@link withSettings} around the running effect sets together, without the program's own settings. */
export const SettingsOverrides = Context.Reference<Settings>("@pathableai/git/SettingsOverrides", {
  defaultValue: () => ({})
})

/**
 * Overrides settings for the effect it wraps, and for nothing else. The innermost override wins, field by field. The
 * variables in `env` are merged by name.
 */
export const withSettings: {
  (settings: Settings): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A, E, R>(self: Effect.Effect<A, E, R>, settings: Settings): Effect.Effect<A, E, R>
} = dual(
  2,
  <A, E, R>(_self: Effect.Effect<A, E, R>, _settings: Settings): Effect.Effect<A, E, R> =>
    Effect.die(new Error("withSettings is not implemented"))
)

/** The settings to start Git with now: the {@link SettingsOverrides} over `base`, which holds the program's own settings. */
export const currentSettings = (_base: Settings): Effect.Effect<FullSettings> =>
  Effect.die(new Error("currentSettings is not implemented"))

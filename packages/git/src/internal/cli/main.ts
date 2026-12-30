import { Effect, Layer, Logger } from "effect"
import { CliConfig, Command, GlobalFlag } from "effect/cli"
import { NoCommand } from "./failures.js"
import { presenter, reportFailure } from "./output.js"
import { version as versionCommand } from "./version.js"

// Without a handler, Effect shows the help and succeeds.
const command = Command.make("pathable-git", {}, () => new NoCommand()).pipe(
  Command.withDescription("Ask questions about a Git repository"),
  Command.withSubcommands([versionCommand])
)

// Without the wizard, which ends with exit status zero when it is cancelled, as if it had answered, and without the log
// level, which changes nothing because the executable logs nothing.
const builtIns = CliConfig.layer({ builtIns: [GlobalFlag.Help, GlobalFlag.Version, GlobalFlag.Completions] })

// A script reads answers from standard output, so no log entry may go there.
const logToStderr = Layer.succeed(Logger.LogToStderr, true)

/** What the executable takes from the process it runs in. */
export interface Process<E> {
  /** The services of the runtime. */
  readonly layer: Layer.Layer<Command.Environment, E>
  /** What the version output calls the runtime. */
  readonly name: string
  /** The installed version of this package. */
  readonly version: string
}

/** The whole executable: handles the request in the arguments, or tells the caller why not and fails. */
export const main = <E>({ layer, name, version }: Process<E>) =>
  Command.run(command, { version: `${version} (${name})` }).pipe(
    Effect.provide(Layer.mergeAll(layer, presenter, builtIns)),
    // Outside the layers, so that a runtime whose own layer fails to build is reported too.
    Effect.tapCause(reportFailure),
    Effect.provide(logToStderr)
  )

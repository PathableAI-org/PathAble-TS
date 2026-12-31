import { Console, Effect, Layer, Logger, Predicate, Stdio, Stream } from "effect"
import { CliConfig, Command, GlobalFlag } from "effect/cli"
import { AnswerNotWritten, NoCommand } from "./failures.js"
import { presenter, reportFailure } from "./output.js"
import { version as versionCommand } from "./version.js"

const name = "pathable-git"

// Without a handler, Effect shows the help and succeeds.
const command = (version: string) =>
  Command.make(name, {}, () => new NoCommand()).pipe(
    Command.withDescription("Ask questions about a Git repository"),
    Command.withSubcommands([versionCommand(name, version)])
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

/**
 * Holds back what `run` shows with `Console.log`, and writes it to standard output once `run` has succeeded. It fails
 * when standard output refuses the write, which `console.log` itself ignores on some runtimes.
 */
const writeAnswer = Effect.fnUntraced(function*<E, R>(run: Effect.Effect<void, E, R>) {
  const console = yield* Console.Console
  const lines: string[] = []
  const log = (...parts: readonly unknown[]) => {
    lines.push(parts.join(" "))
  }
  // The other methods stay the caller's: they are inherited, so none is lost when the console is a class instance.
  const collecting = Object.assign(Object.create(console) as Console.Console, { log })
  yield* Effect.provideService(run, Console.Console, collecting)
  if (lines.length === 0) return
  const stdio = yield* Stdio.Stdio
  // When a disk fills up, Node.js writes part of a chunk and reports success. The last line break goes as a chunk of
  // its own, which cannot be cut short, so writing it fails.
  yield* Stream.run(Stream.make(lines.join("\n"), "\n"), stdio.stdout()).pipe(
    Effect.mapError(({ message, reason }) =>
      new AnswerNotWritten({ reason: Predicate.isError(reason.cause) ? reason.cause.message : message })
    )
  )
})

/** The whole executable: handles the request in the arguments, or tells the caller why not and fails. */
export const main = <E>({ layer, name: runtime, version }: Process<E>) => {
  const shownVersion = `${version} (${runtime})`
  return writeAnswer(Command.run(command(shownVersion), { version: shownVersion })).pipe(
    Effect.provide(Layer.mergeAll(layer, presenter, builtIns)),
    // Outside the layers, so that a runtime whose own layer fails to build is reported too.
    Effect.tapCause(reportFailure),
    Effect.provide(logToStderr)
  )
}

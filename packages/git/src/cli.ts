#!/usr/bin/env node
import { layer, name, runMain } from "#runtime"
import manifest from "@pathableai/git/package.json" with { type: "json" }
import { Cause, Console, Effect, Layer, Logger, Runtime } from "effect"
import { CliConfig, CliOutput, Command, GlobalFlag, TerminalCapabilities } from "effect/cli"

// A script reads answers from standard output, so nothing about a failure may go there. By default Effect puts three
// things there: the help that comes with a refused request, every log entry, and the message of a cancelled wizard.
const presenter = CliOutput.layerPresenter({
  present: Effect.fnUntraced(function*(event) {
    if (event._tag !== "InvalidInvocation") return yield* CliOutput.defaultPresenter.present(event)
    const { canColor } = yield* TerminalCapabilities.TerminalCapabilities
    const formatter = CliOutput.defaultFormatter({ colors: canColor })
    yield* Console.error(formatter.formatHelpDoc(event.helpDoc))
    yield* Console.error(formatter.formatErrors(event.errors))
  })
})
const logToStderr = Layer.succeed(Logger.LogToStderr, true)
// A cancelled wizard also ends with exit status zero, as if it had answered.
const withoutWizard = CliConfig.layer({ builtIns: GlobalFlag.BuiltIns.filter((flag) => flag !== GlobalFlag.Wizard) })

/** Logs why the executable failed, unless it was interrupted or has already told the caller. */
const reportFailure = (cause: Cause.Cause<unknown>) =>
  Cause.hasInterruptsOnly(cause) || !Runtime.getErrorReported(Cause.squash(cause))
    ? Effect.void
    : Effect.logError(cause)

const command = Command.make("pathable-git", {}, () => Console.log(`Hello from ${name}`)).pipe(
  Command.withDescription("Ask questions about a Git repository")
)

command.pipe(
  Command.run({ version: `${manifest.version} (${name})` }),
  Effect.provide(Layer.mergeAll(layer, presenter, withoutWizard)),
  Effect.tapCause(reportFailure),
  Effect.provide(logToStderr),
  // `runMain` would report a failure outside the layers above, on standard output.
  (program) => {
    runMain(program, { disableErrorReporting: true })
  }
)

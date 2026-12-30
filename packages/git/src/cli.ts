#!/usr/bin/env node
import { layer, name, runMain } from "#runtime"
import manifest from "@pathableai/git/package.json" with { type: "json" }
import { Console, Effect, Layer } from "effect"
import { CliOutput, Command, TerminalCapabilities } from "effect/cli"

// By default the help that comes with a refused request goes to standard output, where a script reads answers.
const presenter = CliOutput.layerPresenter({
  present: Effect.fnUntraced(function*(event) {
    if (event._tag !== "InvalidInvocation") return yield* CliOutput.defaultPresenter.present(event)
    const { canColor } = yield* TerminalCapabilities.TerminalCapabilities
    const formatter = CliOutput.defaultFormatter({ colors: canColor })
    yield* Console.error(formatter.formatHelpDoc(event.helpDoc))
    yield* Console.error(formatter.formatErrors(event.errors))
  })
})

const command = Command.make("pathable-git", {}, () => Console.log(`Hello from ${name}`)).pipe(
  Command.withDescription("Ask questions about a Git repository")
)

command.pipe(
  Command.run({ version: `${manifest.version} (${name})` }),
  Effect.provide(Layer.merge(layer, presenter)),
  runMain
)

import { Effect } from "effect"
import { CliOutput, Command } from "effect/cli"

/** The `version` command, which answers as the `--version` option of the command called `name` does. */
export const version = (name: string, version: string) =>
  Command.make(
    "version",
    {},
    Effect.fnUntraced(function*() {
      const presenter = yield* CliOutput.Presenter
      yield* presenter.present({ _tag: "Version", name, version })
    })
  ).pipe(Command.withDescription("Print the version of this package"))

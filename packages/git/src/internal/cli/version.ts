import { Command } from "effect/cli"
import { NotImplemented } from "./failures.js"

/** The `version` command. */
export const version = Command.make("version", {}, () => new NotImplemented({ command: "version" })).pipe(
  Command.withDescription("Print the version of this package")
)

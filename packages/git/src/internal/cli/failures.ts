import { Effect, Schema } from "effect"

/** The caller gave no command. */
export class NoCommand extends Schema.TaggedError<NoCommand>()("NoCommand", {
  hint: Schema.String.pipe(Schema.withConstructorDefault(Effect.succeed("run pathable-git --help")))
}) {
  override readonly message = "no command given"
}

/** The command is known, and nothing answers it yet. */
export class NotImplemented extends Schema.TaggedError<NotImplemented>()("NotImplemented", {
  command: Schema.String
}) {
  override get message(): string {
    return `not implemented: ${this.command}`
  }
}

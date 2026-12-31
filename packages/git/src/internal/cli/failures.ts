import { Schema } from "effect"

/** The caller gave no command. */
export class NoCommand extends Schema.TaggedError<NoCommand>()("NoCommand", {}) {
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

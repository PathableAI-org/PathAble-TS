import { Schema } from "effect"

/** The caller gave no command. */
export class NoCommand extends Schema.TaggedError<NoCommand>()("NoCommand", {}) {
  override readonly message = "no command given"
}

/** Standard output refused some or all of the answer. */
export class AnswerNotWritten extends Schema.TaggedError<AnswerNotWritten>()("AnswerNotWritten", {
  reason: Schema.String
}) {
  override get message(): string {
    return `cannot write the answer: ${this.reason}`
  }
}

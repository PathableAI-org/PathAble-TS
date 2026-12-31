import { Cause, Console, Effect, Runtime, Schema } from "effect"
import { CliOutput } from "effect/cli"
import { AnswerNotWritten, NoCommand } from "./failures.js"

const isNoCommand = Schema.is(NoCommand)
const isAnswerNotWritten = Schema.is(AnswerNotWritten)

// Some messages hold line breaks, and each part of a failure is one line.
const oneLine = (text: string) => text.replaceAll(/\s*[\r\n]\s*/g, " ")

/** Writes why a request was not answered to standard error, so that a script does not read it as an answer. */
const writeFailure = Effect.fnUntraced(function*(message: string, hint?: string) {
  yield* Console.error(`error: ${oneLine(message)}`)
  if (hint !== undefined) yield* Console.error(`hint: ${oneLine(hint)}`)
})

/** Tells the caller why the executable failed, unless it was interrupted or has already told them. */
export const reportFailure = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) return Effect.void
  const error = Cause.squash(cause)
  if (!Runtime.getErrorReported(error)) return Effect.void
  if (isNoCommand(error)) return writeFailure(error.message, "run pathable-git --help")
  return writeFailure(isAnswerNotWritten(error) ? error.message : String(error))
}

/**
 * Writes what Effect's command line shows itself. It replaces what Effect does for refused arguments, which is to write
 * the help page to standard output.
 */
export const presenter = CliOutput.layerPresenter({
  present: (event) =>
    event._tag === "InvalidInvocation"
      ? writeFailure(
        event.errors.map(({ message }) => message).join("; "),
        `run ${event.commandPath.join(" ")} --help`
      )
      : CliOutput.defaultPresenter.present(event)
})

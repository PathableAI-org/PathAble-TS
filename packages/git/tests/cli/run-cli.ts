import * as NodeServices from "@effect/platform-node/NodeServices"
import { Effect, Exit, Layer, Stdio } from "effect"
import { TestConsole } from "effect/testing"
import { main } from "../../src/internal/cli/main.js"

/** Runs the executable's `main` in this process, with the given arguments. */
export const runCli = (...args: readonly string[]) =>
  Effect.gen(function*() {
    const layer = Layer.merge(NodeServices.layer, Stdio.layerTest({ args: Effect.succeed(args) }))
    const exit = yield* Effect.exit(main({ layer, name: "Test", version: "1.2.3" }))
    const text = (lines: readonly unknown[]) => lines.map((line) => `${String(line)}\n`).join("")
    // Runtimes write all three of these to standard output.
    const answers = yield* Effect.all([TestConsole.logLines, TestConsole.infoLines, TestConsole.debugLines])
    return {
      stderr: text(yield* TestConsole.errorLines),
      stdout: text(answers.flat()),
      succeeded: Exit.isSuccess(exit)
    }
  }).pipe(Effect.provide(TestConsole.layer, { local: true }))

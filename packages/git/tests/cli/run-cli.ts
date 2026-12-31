import * as NodeServices from "@effect/platform-node/NodeServices"
import { Effect, Exit, Layer, PlatformError, Sink, Stdio } from "effect"
import { TestConsole } from "effect/testing"
import { main } from "../../src/internal/cli/main.js"

const run = (args: readonly string[], stdout: Stdio.Stdio["stdout"]) =>
  Effect.gen(function*() {
    const layer = Layer.merge(NodeServices.layer, Stdio.layerTest({ args: Effect.succeed(args), stdout }))
    const exit = yield* Effect.exit(main({ layer, name: "Test", version: "1.2.3" }))
    const text = (lines: readonly unknown[]) => lines.map((line) => `${String(line)}\n`).join("")
    // Runtimes write all three of these to standard output.
    const consoled = yield* Effect.all([TestConsole.logLines, TestConsole.infoLines, TestConsole.debugLines])
    return {
      console: text(consoled.flat()),
      stderr: text(yield* TestConsole.errorLines),
      succeeded: Exit.isSuccess(exit)
    }
  }).pipe(Effect.provide(TestConsole.layer, { local: true }))

/** Runs the executable's `main` in this process, with the given arguments. */
export const runCli = (...args: readonly string[]) =>
  Effect.gen(function*() {
    const written: (string | Uint8Array)[] = []
    const { console, stderr, succeeded } = yield* run(
      args,
      () => Sink.forEach((chunk: string | Uint8Array) => Effect.sync(() => written.push(chunk)))
    )
    return { stderr, stdout: written.join("") + console, succeeded }
  })

/** Like `runCli`, with a standard output that refuses every write for the given reason. */
export const runCliUnwritable = (reason: string, ...args: readonly string[]) =>
  Effect.gen(function*() {
    const error = PlatformError.systemError({
      _tag: "Unknown",
      module: "Stdio",
      method: "stdout",
      cause: new Error(reason)
    })
    const { console, stderr, succeeded } = yield* run(args, () => Sink.fail(error))
    return { stderr, stdout: console, succeeded }
  })

import { Effect } from "effect"
import { GitError, GitFailed } from "../../src/errors.js"
import type { Git, GitOutput, RunOptions } from "../../src/git.js"
import { type Settings, SettingsOverrides } from "../../src/settings.js"

/** One call of `run`. */
export interface Call {
  readonly args: readonly string[]
  readonly options: RunOptions
  /** What `withSettings` had set around the call. The settings of the whole program are not in it. */
  readonly settings: Settings
}

/** What Git answers. What is left out is empty, and the exit code is then 0. */
export interface Answer {
  readonly exitCode?: number
  readonly stdout?: string | Uint8Array
  readonly stderr?: string
}

/**
 * A `run` for the tests of the methods that are built on it. It calls `answer` in place of Git, and adds each call to
 * `calls` when it starts.
 *
 * It keeps what the real `run` promises about its result: `text` is `stdout` as text, and an exit code that the caller
 * does not accept is a `GitFailed`. It does not know Git, so `answer` has to refuse a wrong command. Only a real
 * repository, as in the scenarios of the command, shows that the right commands give the right answer.
 *
 * In a property test, generate what `answer` returns. `GitError.fields.reason` generates every way to fail:
 *
 * ```ts
 * const { calls, run } = testRun(() => Effect.fail(new GitError({ method: "run", reason })))
 * const error = yield* Effect.flip(makeChanges(run)())
 * ```
 *
 * To change only some calls, or to record those to the real Git, let `answer` pass the others on:
 *
 * ```ts
 * testRun(({ args, options }) => args[0] === "diff-tree" ? Effect.fail(error) : git.run(args, options))
 * ```
 */
export const testRun = (answer: (call: Call) => Effect.Effect<Answer, GitError>) => {
  const calls: Call[] = []
  const run: Git["Service"]["run"] = Effect.fnUntraced(function*(args: readonly string[], options: RunOptions = {}) {
    const call = { args, options, settings: yield* SettingsOverrides }
    calls.push(call)
    const { exitCode = 0, stderr = "", stdout = "" } = yield* answer(call)
    if (!(options.exitCodes ?? [0]).includes(exitCode)) {
      return yield* new GitError({ method: "run", reason: new GitFailed({ args, exitCode, stderr }) })
    }
    const bytes = typeof stdout === "string" ? new TextEncoder().encode(stdout) : stdout
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)
    return { exitCode, stderr, stdout: bytes, text } satisfies GitOutput
  })
  return { calls, run }
}

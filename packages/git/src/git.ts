import { Context, Effect, type FileSystem, Layer, type Path } from "effect"
import type { ChildProcessSpawner } from "effect/process"
import type { GitError } from "./errors.js"
import { makeRun } from "./git/run.js"
import type { Settings } from "./settings.js"

/** What one call of `run` needs beside the arguments. The settings hold what is the same for every call. */
export interface RunOptions {
  /** What Git reads from standard input. By default, nothing. */
  readonly stdin?: string | Uint8Array | undefined
  /** The exit codes that count as success. By default, only 0. */
  readonly exitCodes?: readonly number[] | undefined
}

/** What Git answered. */
export interface GitOutput {
  /** One of the accepted exit codes. */
  readonly exitCode: number
  /** What Git wrote to standard output, byte for byte. */
  readonly stdout: Uint8Array
  /** `stdout` read as UTF-8. A byte order mark stays, and bytes that are not valid become U+FFFD. */
  readonly text: string
  /** What Git wrote to standard error. */
  readonly stderr: string
}

/** Runs the installed Git. */
export class Git extends Context.Service<Git, {
  /**
   * Runs one Git command, whose arguments no shell reads, and returns once it has ended. The whole output is held in
   * memory. Git takes no optional lock, does not prompt in the terminal and writes its messages in English. A person's
   * display settings stay in effect.
   *
   * When the settings name a folder, inherited variables that tell Git where a repository or a part of it is have no
   * effect. Those in the settings always do.
   *
   * When the time limit passes or the caller interrupts it, Git is asked to stop, and forced to 5 seconds later.
   *
   * Fails with any of the reasons `RepositoryNotFound`, `GitNotStarted`, `GitTimedOut` and `GitFailed`.
   */
  readonly run: (args: readonly string[], options?: RunOptions) => Effect.Effect<GitOutput, GitError>
}>()("@pathableai/git/Git") {
  /** The service, with the settings of the whole program. `withSettings` overrides them for one effect. */
  static readonly layer = (
    settings: Settings = {}
  ): Layer.Layer<Git, never, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      Git,
      Effect.gen(function*() {
        const run = yield* makeRun(settings)
        return { run }
      })
    )
}

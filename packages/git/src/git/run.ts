import { Duration, Effect, FileSystem, Path, Result, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { GitError, GitFailed, GitNotStarted, GitTimedOut, RepositoryNotFound } from "../errors.js"
import type { GitOutput, RunOptions } from "../git.js"
import { currentSettings, type FullSettings, type Settings } from "../settings.js"

/** The variables that tell Git where a repository or a part of it is. */
const locations = [
  "GIT_DIR",
  "GIT_COMMON_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_SHALLOW_FILE",
  "GIT_GRAFT_FILE"
]

/** How Git says that there is no repository. Recent versions have other words for a `.git` file that leads nowhere. */
const noRepository = /not a git repository|gitfile does not point to a valid repository/i

const toCommand = (args: readonly string[], stdin: RunOptions["stdin"], { command, env, folder }: FullSettings) => {
  const [program, ...before] = command
  const removed = folder === undefined ? {} : Object.fromEntries(locations.map((name) => [name, undefined]))
  return ChildProcess.make(program, [...before, "--no-optional-locks", ...args], {
    cwd: folder,
    // English, because the check for a missing repository reads the message.
    env: { ...removed, ...env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
    extendEnv: true,
    forceKillAfter: "5 seconds",
    stdin: stdin === undefined
      ? "ignore"
      : Stream.succeed(typeof stdin === "string" ? new TextEncoder().encode(stdin) : stdin)
  })
}

const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)

/** Reads both outputs at once, because Git waits when nobody reads one that is full. */
const collect = Effect.fnUntraced(function*(handle: ChildProcessSpawner.ChildProcessHandle, args: readonly string[]) {
  const [stdout, stderr, ended] = yield* Effect.all(
    [
      Stream.mkUint8Array(handle.stdout),
      Effect.map(Stream.mkUint8Array(handle.stderr), decode),
      Effect.result(handle.exitCode)
    ],
    { concurrency: "unbounded" }
  ).pipe(Effect.mapError((cause) => new GitFailed({ args, cause, stderr: "" })))
  if (Result.isFailure(ended)) return yield* new GitFailed({ args, cause: ended.failure, stderr })
  return { exitCode: Number(ended.success), stderr, stdout, text: decode(stdout) }
})

/** Builds the `run` method of the `Git` service, whose documentation states what it does. */
export const makeRun = Effect.fnUntraced(function*(base: Settings) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  /** A folder that is missing and a program that is missing give the same error from the process. */
  const notStarted = Effect.fnUntraced(function*(cause: unknown, { command: [program], folder }: FullSettings) {
    if (folder !== undefined) {
      const isFolder = yield* fs.stat(folder).pipe(
        Effect.map(({ type }) => type === "Directory"),
        // BadResource is a path through a file. Any other failure, such as a denied permission, leaves open what is there.
        Effect.catch(({ reason }) => Effect.succeed(reason._tag !== "NotFound" && reason._tag !== "BadResource"))
      )
      if (!isFolder) return yield* new RepositoryNotFound({ folder })
    }
    return yield* new GitNotStarted({ cause, program })
  })

  const start = (args: readonly string[], stdin: RunOptions["stdin"], settings: FullSettings) =>
    spawner.spawn(toCommand(args, stdin, settings)).pipe(
      Effect.catch((cause) => notStarted(cause, settings)),
      Effect.flatMap((handle) => collect(handle, args)),
      Effect.scoped
    )

  /** Git reports a submodule or a remote that is gone in the words it uses for the folder, so this asks it again. */
  const lacksRepository = (stderr: string, settings: FullSettings) =>
    noRepository.test(stderr)
      ? start(["rev-parse", "--git-dir"], undefined, settings).pipe(
        Effect.map(({ exitCode }) => exitCode !== 0),
        Effect.orElseSucceed(() => false)
      )
      : Effect.succeed(false)

  const answer = Effect.fnUntraced(
    function*(args: readonly string[], { exitCodes = [0], stdin }: RunOptions, settings: FullSettings) {
      const output: GitOutput = yield* start(args, stdin, settings)
      const { exitCode, stderr } = output
      if (exitCodes.includes(exitCode)) return output
      return yield* (yield* lacksRepository(stderr, settings))
        ? new RepositoryNotFound({ folder: settings.folder ?? path.resolve() })
        : new GitFailed({ args, exitCode, stderr })
    }
  )

  return Effect.fnUntraced(
    function*(args: readonly string[], options: RunOptions = {}) {
      const settings = yield* currentSettings(base)
      const { timeout } = settings
      const answered = answer(args, options, settings)
      return yield* timeout === undefined ? answered : Effect.timeoutOrElse(answered, {
        duration: timeout,
        orElse: () => Effect.fail(new GitTimedOut({ timeout: Duration.fromInputUnsafe(timeout) }))
      })
    },
    Effect.mapError((reason) => new GitError({ method: "run", reason }))
  )
})

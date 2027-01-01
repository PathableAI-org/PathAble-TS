import * as NodeServices from "@effect/platform-node/NodeServices"
import { afterAll, beforeAll, vi } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Git, type RunOptions, type Settings, withSettings } from "../../src/index.js"

/** Outside this checkout, so that no command in a test can reach the repository that holds this package. */
const root = realpathSync(mkdtempSync(join(tmpdir(), "run-")))
/** Creates an empty folder in the temporary one. */
const folder = (name: string) => {
  const path = join(root, name)
  mkdirSync(path)
  return path
}
const home = folder("home")
/** A folder without a repository, which is the current folder during the tests. */
const outside = folder("outside")
/** The repository that the questions are about. */
const here = folder("here")
/** Another repository, for what must not be asked by mistake. */
const there = folder("there")

const identity = ["-c", "user.name=Someone", "-c", "user.email=someone@example.com"]

/** Runs Git without the package, gives it `input` to read and returns what it writes. */
const gitWith = (input: string, path: string, ...args: readonly string[]) =>
  execFileSync("git", [...identity, ...args], { cwd: path, encoding: "utf8", input, stdio: "pipe" })

/** Runs Git without the package, and returns what it writes. */
const git = (path: string, ...args: readonly string[]) => gitWith("", path, ...args)

/** Creates a repository with one commit. */
const createRepository = (path: string) => {
  git(path, "init", "--quiet", "--initial-branch=main")
  writeFileSync(join(path, "file"), path)
  git(path, "add", "--all")
  git(path, "commit", "--quiet", "--message", "A commit")
}

const checkout = process.cwd()

beforeAll(() => {
  // The pre-commit hook of this checkout sets some, and they would point every test at it.
  for (const name of Object.keys(process.env).filter((variable) => variable.startsWith("GIT_"))) {
    vi.stubEnv(name, undefined)
  }
  // Git asks this program for a password before it asks in the terminal.
  vi.stubEnv("SSH_ASKPASS", undefined)
  vi.stubEnv("HOME", home)
  vi.stubEnv("XDG_CONFIG_HOME", undefined)
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1")
  process.chdir(outside)
  createRepository(here)
  createRepository(there)
})

afterAll(() => {
  process.chdir(checkout)
  vi.unstubAllEnvs()
  rmSync(root, { force: true, maxRetries: 5, recursive: true })
})

/** Calls `run` on the service that the effect is given. */
const call = (args: readonly string[], options?: RunOptions) =>
  Effect.gen(function*() {
    const { run } = yield* Git
    return yield* run(args, options)
  })

/** The service with the given settings. */
const layer = (settings?: Settings) => Git.layer(settings).pipe(Layer.provide(NodeServices.layer))

/** Calls `run` on a service with the given settings. */
const runWith = (settings: Settings | undefined, args: readonly string[], options?: RunOptions) =>
  call(args, options).pipe(Effect.provide(layer(settings)))

/** Calls `run` in the repository `here`. */
const run = (args: readonly string[], options?: RunOptions) => runWith({ folder: here }, args, options)

/** Arguments that make the real Git run a script, whose output and exit code Git passes on as its own. */
const script = (text: string) => ["-c", `alias.script=!${text}`, "script"]

/** Runs an effect while this process has other variables, or another current folder, for Git to inherit. */
const inherited = <A, E, R>(
  { cwd = outside, env = {} }: { readonly cwd?: string; readonly env?: Readonly<Record<string, string>> },
  effect: Effect.Effect<A, E, R>
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const before = Object.keys(env).map((name) => [name, process.env[name]] as const)
      process.chdir(cwd)
      Object.assign(process.env, env)
      return before
    }),
    () => effect,
    (before) =>
      Effect.sync(() => {
        process.chdir(outside)
        for (const [name, value] of before) {
          if (value === undefined) Reflect.deleteProperty(process.env, name)
          else process.env[name] = value
        }
      })
  )

/** Calls `run` with settings that `withSettings` gives to that call alone, over those of the service. */
const runOverriding = (settings: Settings, args: readonly string[], base?: Settings) =>
  // The layer is built outside the override, as in a program that builds it once.
  call(args).pipe(withSettings(settings), Effect.provide(layer(base)))

/** The two ways to give a setting. */
const ways = [
  { way: "Git.layer", using: (settings: Settings, args: readonly string[]) => runWith(settings, args) },
  { way: "withSettings", using: (settings: Settings, args: readonly string[]) => runOverriding(settings, args) }
]

export {
  call,
  createRepository,
  folder,
  git,
  gitWith,
  here,
  inherited,
  layer,
  outside,
  run,
  runOverriding,
  runWith,
  script,
  there,
  ways
}

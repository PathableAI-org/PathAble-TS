import { execFile } from "node:child_process"
import {
  accessSync,
  constants,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
import { manager, type Runtime, runtime } from "./environment.js"

/** What a caller sees of a command. */
interface Result {
  /** `null` when the command was ended from outside, such as by the time limit. */
  readonly status: number | null
  readonly stderr: string
  readonly stdout: string
}

const packageFolder = resolve(import.meta.dirname, "../..")
const require = createRequire(import.meta.url)

const onPath = (program: string): string => {
  const found = (process.env.PATH ?? "").split(delimiter).map((folder) => join(folder, program)).find((path) => {
    try {
      accessSync(path, constants.X_OK)
      return true
    } catch {
      return false
    }
  })
  if (found === undefined) throw new Error(`The end-to-end tests need ${program} on the PATH`)
  return realpathSync(found)
}

/**
 * The native program of each runtime. Bun and Deno come from inside their npm packages, because the commands those
 * packages install are scripts that may need Node.js.
 */
const runtimes: Readonly<Record<Runtime, string>> = {
  bun: join(dirname(require.resolve("bun/package.json")), "bin/bun.exe"),
  deno: join(dirname(require.resolve("deno/package.json")), "deno"),
  node: process.execPath
}

/**
 * What a machine has besides the runtimes and npm. The scripts that pnpm installs for a package's executable call the
 * shell's programs, and one step calls `mkfifo`.
 */
const programs = ["dirname", "git", "mkfifo", "pnpm", "sed", "sh", "uname"]

/** Settings that some networks need to reach the npm registry. Commands get no other variable of the person's. */
const networkSettings = Object.fromEntries(
  ["HTTPS_PROXY", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE"].flatMap((name) => {
    const value = process.env[name]
    return value === undefined ? [] : [[name, value]]
  })
)

/** A temporary folder, outside the repository, that stands in for a machine with applications on it. */
const makeMachine = () => {
  const folder = mkdtempSync(join(tmpdir(), "installed-"))
  const home = join(folder, "home")
  mkdirSync(home)

  /** Adds a shell script to a folder on the PATH. */
  const addScript = (bin: string, name: string, line: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${line}\n`, { mode: 0o755 })
  }

  /**
   * Creates a folder that is the whole PATH of a command, with one working runtime. The other two are there, and end
   * with a failure when anything starts them, so a command that succeeds ran on the working one. npm needs Node.js for
   * itself, so it gets it by its full path.
   */
  const createPath = (working: Runtime): string => {
    const bin = mkdtempSync(join(folder, "bin-"))
    for (const program of programs) symlinkSync(onPath(program), join(bin, program))
    addScript(bin, "npm", `exec "${runtimes.node}" "${onPath("npm")}" "$@"`)
    addScript(bin, "npx", `exec "${runtimes.node}" "${onPath("npx")}" "$@"`)
    for (const [name, program] of Object.entries(runtimes)) {
      if (name === working) symlinkSync(program, join(bin, name))
      else addScript(bin, name, `echo "${name} was started" >&2; exit 97`)
    }
    return bin
  }

  const runWith = (path: string, cwd: string, command: string): Promise<Result> => {
    const env = {
      ...networkSettings,
      GIT_CONFIG_NOSYSTEM: "1",
      HOME: home,
      LC_ALL: "C.UTF-8",
      PATH: path,
      // Otherwise `pnpm exec` installs again in a repository that links to an application's `node_modules`.
      pnpm_config_verify_deps_before_run: "false"
    }
    return new Promise((done) => {
      const child = execFile("/bin/sh", ["-c", command], { cwd, env, timeout: 60_000 }, (_error, stdout, stderr) => {
        done({ status: child.exitCode, stderr, stdout })
      })
    })
  }

  const path = createPath(runtime)
  /** Runs a shell command in `cwd`, where only this run's runtime works. */
  const run = (cwd: string, command: string) => runWith(path, cwd, command)

  const installPath = createPath("node")
  /** Installs what an application lists. The package manager gets Node.js for that, whatever the run's runtime is. */
  const install = (application: string) => runWith(installPath, application, `${manager} install`)

  // No path below holds the version, so that a command that prints a path does not seem to report its version.

  /** Packs the built package as the given version, and returns the tarball's path. */
  const pack = async (version: string): Promise<string> => {
    const copy = mkdtempSync(join(folder, "package-"))
    const tarball = `${copy}.tgz`
    const manifest = JSON.parse(readFileSync(join(packageFolder, "package.json"), "utf8")) as object
    cpSync(join(packageFolder, "dist"), join(copy, "dist"), { recursive: true })
    writeFileSync(join(copy, "package.json"), JSON.stringify({ ...manifest, devDependencies: {}, version }))
    const packed = await runWith(installPath, copy, `pnpm pack --out ${tarball}`)
    if (packed.status !== 0) throw new Error(`pnpm pack failed: ${packed.stdout}${packed.stderr}`)
    return tarball
  }

  /** Creates an application whose `package.json` lists only the packed package, and returns its folder. */
  const createApplication = (tarball: string, scripts: Readonly<Record<string, string>>): string => {
    const application = mkdtempSync(join(folder, "application-"))
    const devDependencies = { "@pathableai/git": `file:${tarball}` }
    const manifest = { devDependencies, name: "application", private: true, scripts }
    writeFileSync(join(application, "package.json"), JSON.stringify(manifest))
    return application
  }

  const remove = () => {
    rmSync(folder, { force: true, maxRetries: 5, recursive: true })
  }

  return { createApplication, install, pack, remove, run }
}

export { makeMachine, type Result }

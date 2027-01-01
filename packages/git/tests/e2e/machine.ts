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
  if (found === undefined) throw new Error(`The installed tests need ${program} on the PATH`)
  return realpathSync(found)
}

/**
 * The native program of each runtime. Bun and Deno come from inside their npm packages, because the commands those
 * packages install are scripts that may need Node.js.
 */
const runtimes = {
  bun: join(dirname(require.resolve("bun/package.json")), "bin/bun.exe"),
  deno: join(dirname(require.resolve("deno/package.json")), "deno"),
  node: process.execPath
}

type Runtime = keyof typeof runtimes

/** The scripts that pnpm installs for a package's executable call these, and one test calls `mkfifo`. */
const shellPrograms = ["dirname", "mkfifo", "sed", "sh", "uname"]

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
   * Creates the folder that is the whole PATH of a machine with one working runtime. The other two are there, and end
   * with a failure when anything starts them, so a command that succeeds ran on the working one. npm needs Node.js for
   * itself, so it gets it by its full path.
   */
  const createPath = (working: Runtime): string => {
    const bin = join(folder, `bin-${working}`)
    mkdirSync(bin)
    for (const program of shellPrograms) symlinkSync(onPath(program), join(bin, program))
    symlinkSync(onPath("pnpm"), join(bin, "pnpm"))
    addScript(bin, "npm", `exec "${runtimes.node}" "${onPath("npm")}" "$@"`)
    addScript(bin, "npx", `exec "${runtimes.node}" "${onPath("npx")}" "$@"`)
    for (const [name, program] of Object.entries(runtimes)) {
      if (name === working) symlinkSync(program, join(bin, name))
      else addScript(bin, name, `echo "${name} was started" >&2; exit 97`)
    }
    return bin
  }
  const paths = { bun: createPath("bun"), deno: createPath("deno"), node: createPath("node") }

  /** Runs a shell command in `cwd`, on a machine where only `runtime` works. */
  const run = (cwd: string, runtime: Runtime, command: string): Promise<Result> => {
    const env = { ...networkSettings, HOME: home, PATH: paths[runtime] }
    return new Promise((done) => {
      const child = execFile("/bin/sh", ["-c", command], { cwd, env, timeout: 60_000 }, (_error, stdout, stderr) => {
        done({ status: child.exitCode, stderr, stdout })
      })
    })
  }

  // No path below holds the version, so that a command that prints a path does not seem to report its version.

  /** Packs the built package as the given version, and returns the tarball's path. */
  const pack = async (version: string): Promise<string> => {
    const copy = mkdtempSync(join(folder, "package-"))
    const tarball = `${copy}.tgz`
    const manifest = JSON.parse(readFileSync(join(packageFolder, "package.json"), "utf8")) as object
    cpSync(join(packageFolder, "dist"), join(copy, "dist"), { recursive: true })
    writeFileSync(join(copy, "package.json"), JSON.stringify({ ...manifest, devDependencies: {}, version }))
    const packed = await run(copy, "node", `pnpm pack --out ${tarball}`)
    if (packed.status !== 0) throw new Error(`pnpm pack failed: ${packed.stdout}${packed.stderr}`)
    return tarball
  }

  /** Creates an application whose `package.json` lists only the packed package, and returns its folder. */
  const createApplication = (name: string, tarball: string, scripts: Readonly<Record<string, string>>): string => {
    const application = mkdtempSync(join(folder, `${name}-`))
    const devDependencies = { "@pathableai/git": `file:${tarball}` }
    writeFileSync(join(application, "package.json"), JSON.stringify({ devDependencies, name, private: true, scripts }))
    return application
  }

  const remove = () => {
    rmSync(folder, { force: true, maxRetries: 5, recursive: true })
  }

  return { createApplication, pack, remove, run }
}

export { makeMachine, type Result, type Runtime }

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
 * Every program a command may need. Bun and Deno are the native programs inside their npm packages, because the commands
 * those packages install are scripts that may need Node.js.
 */
const programs = {
  bun: join(dirname(require.resolve("bun/package.json")), "bin/bun.exe"),
  deno: join(dirname(require.resolve("deno/package.json")), "deno"),
  dirname: onPath("dirname"),
  node: process.execPath,
  npm: onPath("npm"),
  npx: onPath("npx"),
  pnpm: onPath("pnpm"),
  sed: onPath("sed"),
  sh: onPath("sh"),
  uname: onPath("uname")
}

type Program = keyof typeof programs

/** The scripts that pnpm installs for a package's executable call these. */
const shellPrograms: readonly Program[] = ["dirname", "sed", "sh", "uname"]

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

  /** Runs a shell command in `cwd`, on a machine that has only the programs in `available`. */
  const run = (cwd: string, available: readonly Program[], command: string): Promise<Result> => {
    const bin = mkdtempSync(join(folder, "bin-"))
    for (const program of new Set([...shellPrograms, ...available])) symlinkSync(programs[program], join(bin, program))
    const env = { ...networkSettings, HOME: home, PATH: bin }
    return new Promise((done) => {
      const child = execFile(programs.sh, ["-c", command], { cwd, env, timeout: 60_000 }, (_error, stdout, stderr) => {
        done({ status: child.exitCode, stderr, stdout })
      })
    })
  }

  /** Packs the built package as the given version, and returns the tarball's path. */
  const pack = async (version: string): Promise<string> => {
    const copy = join(folder, `package-${version}`)
    const tarball = join(folder, `${version}.tgz`)
    const manifest = JSON.parse(readFileSync(join(packageFolder, "package.json"), "utf8")) as object
    cpSync(join(packageFolder, "dist"), join(copy, "dist"), { recursive: true })
    writeFileSync(join(copy, "package.json"), JSON.stringify({ ...manifest, devDependencies: {}, version }))
    const packed = await run(copy, ["pnpm", "node"], `pnpm pack --out ${tarball}`)
    if (packed.status !== 0) throw new Error(`pnpm pack failed: ${packed.stdout}${packed.stderr}`)
    return tarball
  }

  /** Creates an application whose `package.json` lists only the packed package, and returns its folder. */
  const createApplication = (name: string, tarball: string, scripts: Readonly<Record<string, string>>): string => {
    const application = join(folder, name)
    mkdirSync(application)
    const devDependencies = { "@pathableai/git": `file:${tarball}` }
    writeFileSync(join(application, "package.json"), JSON.stringify({ devDependencies, name, private: true, scripts }))
    return application
  }

  const remove = () => {
    rmSync(folder, { force: true, maxRetries: 5, recursive: true })
  }

  return { createApplication, pack, remove, run }
}

export { makeMachine, type Program, type Result }

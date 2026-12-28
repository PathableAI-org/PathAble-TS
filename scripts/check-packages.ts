/**
 * Checks the publishable packages as a consumer gets them. Run after `pnpm build`:
 *
 *   node scripts/check-packages.ts
 *
 * It packs each package that is not private, runs publint and Are The Types Wrong on each tarball, then installs each
 * tarball, with its peer dependencies, into its own empty project outside the repository and imports every entry point.
 * Exits 1 when any step fails.
 */
import { execFileSync } from "node:child_process"
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"

interface Manifest {
  readonly exports?: Readonly<Record<string, unknown>> | string
  readonly name: string
  readonly private?: boolean
}

const root = resolve(import.meta.dirname, "..")

const run = (cwd: string, command: string, args: readonly string[]): void => {
  execFileSync(command, args, { cwd, stdio: "inherit" })
}

/** The import specifier of each entry point. A pattern entry point names no single module, so it is left out. */
const specifiers = ({ exports, name }: Manifest): readonly string[] =>
  (typeof exports === "object" ? Object.keys(exports) : ["."])
    .filter((entry) => !entry.includes("*") && !entry.endsWith(".json"))
    .map((entry) => entry === "." || !entry.startsWith(".") ? name : name + entry.slice(1))

const packages = globSync("packages/*/package.json", { cwd: root })
  .map((path) => ({
    directory: join(root, dirname(path)),
    manifest: JSON.parse(readFileSync(join(root, path), "utf8")) as Manifest
  }))
  .filter(({ manifest }) => manifest.private !== true)

/** Packs a package into `tarball` and checks its entry points and types. */
const packAndLint = (directory: string, tarball: string): void => {
  run(directory, "pnpm", ["pack", "--out", tarball])
  run(root, "pnpm", ["exec", "publint", "run", tarball, "--strict"])
  run(root, "pnpm", ["exec", "attw", tarball, "--profile", "esm-only"])
}

/**
 * Installs one package into the empty project `consumer` and imports its entry points. Each package gets its own
 * project without hoisting, so one that imports a dependency it does not declare fails.
 */
const installAndImport = (consumer: string, manifest: Manifest, tarballs: Readonly<Record<string, string>>): void => {
  mkdirSync(consumer)
  // JSON is YAML. The overrides make a package that depends on another resolve to its tarball, not to npm.
  writeFileSync(join(consumer, "pnpm-workspace.yaml"), JSON.stringify({ hoist: false, overrides: tarballs }))
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify({ dependencies: { [manifest.name]: tarballs[manifest.name] }, private: true, type: "module" })
  )
  run(consumer, "pnpm", ["install", "--ignore-scripts"])
  const entryPoints = specifiers(manifest)
  writeFileSync(
    join(consumer, "import.js"),
    entryPoints.map((specifier) => `await import(${JSON.stringify(specifier)})\n`).join("")
  )
  run(consumer, process.execPath, ["import.js"])
  process.stdout.write(`Installed and imported: ${entryPoints.join(", ")}\n`)
}

const checkPackages = (scratch: string): void => {
  const tarballPath = (index: number) => join(scratch, `${String(index)}.tgz`)
  const tarballs = Object.fromEntries(
    packages.map(({ manifest }, index) => [manifest.name, `file:${tarballPath(index)}`] as const)
  )
  packages.forEach(({ directory }, index) => {
    packAndLint(directory, tarballPath(index))
  })
  packages.forEach(({ manifest }, index) => {
    installAndImport(join(scratch, `consumer-${String(index)}`), manifest, tarballs)
  })
}

if (packages.length === 0) {
  process.stdout.write("No publishable packages to check\n")
} else {
  const scratch = mkdtempSync(join(tmpdir(), "check-packages-"))
  try {
    checkPackages(scratch)
  } finally {
    rmSync(scratch, { force: true, recursive: true })
  }
}

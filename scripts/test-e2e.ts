/**
 * Runs the end-to-end scenarios in a chosen environment: `pnpm test:e2e --runtime bun --manager npm --git <path>`.
 * `vitest.config.ts` gives a choice that is left out its default. Every other argument goes to Vitest.
 */
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join, resolve } from "node:path"
import { parseArgs } from "node:util"

const args = process.argv.slice(2)
const { tokens } = parseArgs({
  allowPositionals: true,
  args,
  options: { git: { type: "string" }, manager: { type: "string" }, runtime: { type: "string" } },
  strict: false,
  tokens: true
})

const env = { ...process.env }
const choices = new Map<string, string>()
const ours = new Set<number>()
for (const token of tokens) {
  if (token.kind !== "option" || !["git", "manager", "runtime"].includes(token.name)) continue
  if (!token.value) throw new Error(`--${token.name} needs a value`)
  choices.set(token.name, token.value)
  ours.add(token.index)
  if (!token.inlineValue) ours.add(token.index + 1)
}

const run = (command: string, parameters: readonly string[]) =>
  spawnSync(command, parameters, { env, stdio: "inherit" }).status ?? 1

const bin = mkdtempSync(join(tmpdir(), "e2e-git-"))
try {
  const git = choices.get("git")
  if (git !== undefined) {
    // First on the PATH, so that the tests and the executable both find this one.
    const quoted = `'${resolve(git).replaceAll("'", `'\\''`)}'`
    writeFileSync(join(bin, "git"), `#!/bin/sh\nexec ${quoted} "$@"\n`, { mode: 0o755 })
    env.PATH = `${bin}${delimiter}${env.PATH ?? ""}`
  }
  const runtime = choices.get("runtime")
  const manager = choices.get("manager")
  if (runtime !== undefined) env.E2E_RUNTIME = runtime
  if (manager !== undefined) env.E2E_MANAGER = manager
  // Shows which Git the run uses, and stops when there is none.
  process.exitCode = run("git", ["--version"]) ||
    run("vitest", ["run", "--project", "* scenarios", ...args.filter((_, index) => !ours.has(index))])
} finally {
  rmSync(bin, { force: true, recursive: true })
}

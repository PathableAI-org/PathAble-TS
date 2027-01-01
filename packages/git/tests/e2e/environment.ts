/**
 * The runtime and the package manager of this run. `vitest.config.ts` makes a project for each pair that the person
 * chose, and a scenario names neither.
 */
type Runtime = "bun" | "deno" | "node"
type Manager = "npm" | "pnpm"

const runtime = process.env.E2E_RUNTIME as Runtime
const manager = process.env.E2E_MANAGER as Manager

/** How the executable names each runtime. */
const runtimeName = { bun: "Bun", deno: "Deno", node: "Node.js" }[runtime]

/** Starts the executable on the runtime, from a place where the application's commands are on the PATH. */
const executable = {
  bun: "bun --bun pathable-git",
  deno: "deno run -A npm:@pathableai/git/pathable-git",
  node: "pathable-git"
}[runtime]

/** Makes the package manager run a command in the application that is the current folder. */
const exec = (command: string) => manager === "npm" ? `npm exec -c '${command}'` : `pnpm exec ${command}`

/** The same for a whole line of shell, which may not hold a single quote. */
const execShell = (line: string) => manager === "npm" ? exec(line) : exec(`sh -c '${line}'`)

export { exec, execShell, executable, type Manager, manager, type Runtime, runtime, runtimeName }

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { defineParameterType, Given, Then, When } from "quickpickle"
import { expect } from "vitest"
import { install, runIn, script } from "./applications.js"
import { exec, execShell, executable, manager, runtimeName } from "./environment.js"
import { addApplication } from "./repository.js"
import type { World } from "./world.js"

/** How the system words each reason for which a write fails. */
const reasons: Readonly<Record<string, RegExp>> = {
  "the disk is full": /no space left/i,
  "the file is too large": /too large/i,
  "the pipe is broken": /broken pipe|EPIPE/i
}

defineParameterType({
  name: "reason",
  regexp: Object.keys(reasons),
  transformer: (name: string) => reasons[name]
})

Given("an application with version {word} of the package", async (world: World, version: string) => {
  world.application = await install(version)
})

// The command

const runShell = async (world: World, command: string) => {
  world.result = await runIn(world.folder, command)
}

/** The shell command that starts the executable in the scenario's folder with the given arguments. */
const start = (args: string) => exec(`${executable} ${args}`)

/** Runs the executable. A scenario with a repository runs it there, and compares its answer as JSON. */
const run = async (world: World, args: string) => {
  if (!world.hasRepository) return runShell(world, start(args))
  addApplication(world.repository, (await install("7.3.1")).folder)
  // The setting stops `pnpm exec` from installing again because `node_modules` is a link. An application needs no setting.
  await runShell(world, `pnpm_config_verify_deps_before_run=false ${start(`${args} --json`)}`)
}

When("I run {string}", run)

When("I run {string} with the full ID of {string}", async (world: World, args: string, name: string) => {
  await run(world, `${args} ${world.repository.git("rev-parse", name)}`)
})

When("I run {string} with the short ID of {string}", async (world: World, args: string, name: string) => {
  await run(world, `${args} ${world.repository.git("rev-parse", "--short", name)}`)
})

When("I run {string} with npx", async (world: World, args: string) => {
  await runShell(world, `npx -c '${executable} ${args}'`)
})

When("I run {string} without any permission", async (world: World, args: string) => {
  await runShell(world, exec(`deno run --no-prompt npm:@pathableai/git/pathable-git ${args}`))
})

When("I run a script that asks for the version", async (world: World) => {
  await runShell(world, `${manager} run ${script.name}`)
})

When("I run {string} with the answer going to a full disk", async (world: World, args: string) => {
  await runShell(world, `${start(args)} > /dev/full`)
})

When(
  "I run {string} with the answer going to a file that holds only part of it",
  async (world: World, args: string) => {
    // The limit is far smaller than the answer. Ignoring the signal turns it into a failed write. Only the executable gets
    // the limit, because npm writes files of its own.
    await runShell(world, execShell(`trap "" XFSZ; ulimit -f 1; ${executable} ${args} > cut-off`))
    if (readFileSync(join(world.folder, "cut-off"), "utf8") === "") throw new Error("No part was written")
  }
)

When("I run {string} with the answer going to a reader that has stopped", async (world: World, args: string) => {
  // The command waits for the line that the reader sends just after it closes its end of the pipe. The shell's own
  // status is the reader's, so the command's goes to standard error, after its reason.
  await runShell(
    world,
    `mkfifo reader; { read -r _ < reader; ${start(args)}; echo "status $?" >&2; } | { exec <&-; echo gone > reader; }`
  )
  const status = /^status (\d+)$/m.exec(world.result.stderr)?.[1]
  world.result = { ...world.result, status: status === undefined ? null : Number(status) }
})

// The outcome

Then("it succeeds", ({ result }: World) => {
  expect(result).toMatchObject({ status: 0 })
})

Then("it fails", ({ result }: World) => {
  expect(result).toMatchObject({
    status: expect.toSatisfy((status) => typeof status === "number" && status > 0) as number
  })
})

Then("the answer contains {string}", ({ result }: World, text: string) => {
  expect(result.stdout).toContain(text)
})

Then("the answer names the runtime", ({ result }: World) => {
  expect(result.stdout).toContain(runtimeName)
})

Then("there is no answer", ({ result }: World) => {
  expect(result.stdout).toBe("")
})

Then("the reason contains {string}", ({ result }: World, text: string) => {
  expect(result.stderr).toContain(text)
})

Then("the reason is that {reason}", ({ result }: World, reason: RegExp) => {
  expect(result.stderr).toMatch(reason)
})

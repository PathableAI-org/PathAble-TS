import { readFileSync } from "node:fs"
import { join } from "node:path"
import { defineParameterType, Given, Then, When } from "quickpickle"
import { expect } from "vitest"
import { install, type Manager, requireRuntime, runIn } from "./applications.js"
import type { Runtime } from "./machine.js"
import type { World } from "./world.js"

const runtimes: Readonly<Record<string, Runtime>> = { Bun: "bun", Deno: "deno", "Node.js": "node" }

/** How the system words each reason for which a write fails. */
const reasons: Readonly<Record<string, RegExp>> = {
  "the disk is full": /no space left/i,
  "the file is too large": /too large/i,
  "the pipe is broken": /broken pipe|EPIPE/i
}

defineParameterType({ name: "manager", regexp: /npm|pnpm/ })
defineParameterType({ name: "runtime", regexp: /Node\.js|Bun|Deno/, transformer: (name: string) => runtimes[name] })
defineParameterType({
  name: "reason",
  regexp: Object.keys(reasons),
  transformer: (name: string) => reasons[name]
})

// The machine and its applications

Given("only {runtime} works on the machine", async (world: World, runtime: Runtime) => {
  await requireRuntime(runtime)
  world.runtime = runtime
})

Given(
  "an application that {manager} installed with version {word} of the package",
  async (world: World, manager: Manager, version: string) => {
    world.application = await install(manager, version)
  }
)

// The command

const run = async (world: World, command: string) => {
  world.result = await runIn(world.application, world.runtime, command)
}

When("{manager} runs the script {string}", async (world: World, manager: Manager, script: string) => {
  await run(world, `${manager} run "${script}"`)
})

When("a caller there runs {string}", run)

When("a caller there runs {string} with the answer going to a full disk", async (world: World, command: string) => {
  await run(world, `${command} > /dev/full`)
})

When(
  "a caller there runs {string} with the answer going to a file that holds only part of it",
  async (world: World, command: string) => {
    const file = `cut-off-${world.runtime}`
    // The limit is far smaller than the answer. Ignoring the signal turns it into a failed write.
    await run(world, `trap '' XFSZ; ulimit -f 1; ${command} > ${file}`)
    if (readFileSync(join(world.application.folder, file), "utf8") === "") throw new Error("No part was written")
  }
)

When(
  "a caller there runs {string} with the answer going to a reader that has stopped",
  async (world: World, command: string) => {
    // The command waits for the line that the reader sends just after it closes its end of the pipe. The shell's own
    // status is the reader's, so the command's goes to standard error, after its reason.
    const pipe = `reader-${world.runtime}`
    await run(
      world,
      `mkfifo ${pipe}; { read -r _ < ${pipe}; ${command}; echo "status $?" >&2; } | { exec <&-; echo gone > ${pipe}; }`
    )
    const status = /^status (\d+)$/m.exec(world.result.stderr)?.[1]
    world.result = { ...world.result, status: status === undefined ? null : Number(status) }
  }
)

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

Then("there is no answer", ({ result }: World) => {
  expect(result.stdout).toBe("")
})

Then("the reason contains {string}", ({ result }: World, text: string) => {
  expect(result.stderr).toContain(text)
})

Then("the reason is that {reason}", ({ result }: World, reason: RegExp) => {
  expect(result.stderr).toMatch(reason)
})

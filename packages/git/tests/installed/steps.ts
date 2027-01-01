import { readFileSync } from "node:fs"
import { join } from "node:path"
import { AfterAll, defineParameterType, Given, QuickPickleWorld, setWorldConstructor, Then, When } from "quickpickle"
import { expect } from "vitest"
import { makeMachine, type Result, type Runtime } from "./machine.js"

type Manager = "npm" | "pnpm"

/** An application on the machine, and how its installation ended. */
interface Application {
  readonly folder: string
  readonly installation: Result
}

/** What the steps of one scenario share. */
class World extends QuickPickleWorld {
  #application: Application | undefined
  #result: Result | undefined
  #runtime: Runtime | undefined

  get application(): Application {
    if (this.#application === undefined) throw new Error("The scenario has no application yet")
    return this.#application
  }

  set application(application: Application) {
    this.#application = application
  }

  /** How the scenario's command ended. */
  get result(): Result {
    if (this.#result === undefined) throw new Error("The scenario has run nothing yet")
    return this.#result
  }

  set result(result: Result) {
    this.#result = result
  }

  /** The one runtime that works. */
  get runtime(): Runtime {
    if (this.#runtime === undefined) throw new Error("The scenario names no runtime yet")
    return this.#runtime
  }

  set runtime(runtime: Runtime) {
    this.#runtime = runtime
  }
}

setWorldConstructor(World)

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

/** The scripts of every application, each under its own text. */
const scripts = Object.fromEntries(
  ["pathable-git", "bun --bun pathable-git", "deno run -A npm:@pathableai/git/pathable-git"].map((command) => [
    `${command} --version`,
    `${command} --version`
  ])
)

// The scenarios share one machine and its applications, because they change neither and an installation is slow.

const machine = makeMachine()

/** Makes `create` run once for each key, also when scenarios ask for the same one at the same time. */
const once = <Key extends string, Value>(create: (key: Key) => Promise<Value>) => {
  const created = new Map<Key, Promise<Value>>()
  return (key: Key): Promise<Value> => {
    const value = created.get(key) ?? create(key)
    created.set(key, value)
    return value
  }
}

const pack = once((version: string) => machine.pack(version))

const install = once(async (name: `${Manager} ${string}`): Promise<Application> => {
  const [manager, version] = name.split(" ") as [Manager, string]
  const folder = machine.createApplication(`${manager}-${version}`, await pack(version), scripts)
  return { folder, installation: await machine.run(folder, "node", `${manager} install`) }
})

const installed = async (manager: Manager, version = "7.3.1"): Promise<Application> => {
  const application = await install(`${manager} ${version}`)
  const { status, stderr, stdout } = application.installation
  if (status !== 0) throw new Error(`${manager} install failed: ${stdout}${stderr}`)
  return application
}

/**
 * Fails unless each package manager can start the runtime, so that a machine that cannot is not taken for a fault in the
 * executable.
 */
const requireRuntime = once(async (runtime: Runtime) => {
  const ways = [
    { command: `npm exec -c '${runtime} --version'`, manager: "npm" },
    { command: `npx -c '${runtime} --version'`, manager: "npm" },
    { command: `pnpm exec ${runtime} --version`, manager: "pnpm" }
  ] as const
  await Promise.all(ways.map(async ({ command, manager }) => {
    const { status, stderr } = await machine.run((await installed(manager)).folder, runtime, command)
    if (status !== 0) throw new Error(`The machine does not run ${command}: ${stderr}`)
  }))
})

AfterAll(() => {
  machine.remove()
  return Promise.resolve()
})

// The machine and its applications

Given("only {runtime} works on the machine", (world: World, runtime: Runtime) => {
  world.runtime = runtime
})

// The step that installs it creates it.
Given("an application that lists the package", () => undefined)

Given("an application that {manager} installed", async (world: World, manager: Manager) => {
  await requireRuntime(world.runtime)
  world.application = await installed(manager)
})

Given(
  "an application that {manager} installed with version {word} of the package",
  async (world: World, manager: Manager, version: string) => {
    await requireRuntime(world.runtime)
    world.application = await installed(manager, version)
  }
)

// The command

const run = async (world: World, command: string) => {
  world.result = await machine.run(world.application.folder, world.runtime, command)
}

When("{manager} installs it", async (world: World, manager: Manager) => {
  world.result = (await install(`${manager} 7.3.1`)).installation
})

When("{manager} runs the script {string}", async (world: World, manager: Manager, script: string) => {
  await run(world, `${manager} run "${script}"`)
})

When("I run {string}", run)

When("I run {string} with its answer going to a full disk", async (world: World, command: string) => {
  await run(world, `${command} > /dev/full`)
})

When(
  "I run {string} with its answer going to a file that holds only part of it",
  async (world: World, command: string) => {
    const file = `cut-off-${world.runtime}`
    // The limit is far smaller than the answer. Ignoring the signal turns it into a failed write.
    await run(world, `trap '' XFSZ; ulimit -f 1; ${command} > ${file}`)
    if (readFileSync(join(world.application.folder, file), "utf8") === "") throw new Error("No part was written")
  }
)

When("I run {string} with its answer going to a reader that has stopped", async (world: World, command: string) => {
  // The command waits for the line that the reader sends just after it closes its end of the pipe. The shell's own
  // status is the reader's, so the command's goes to standard error, after its reason.
  const pipe = `reader-${world.runtime}`
  await run(
    world,
    `mkfifo ${pipe}; { read -r _ < ${pipe}; ${command}; echo "status $?" >&2; } | { exec <&-; echo gone > ${pipe}; }`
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

Then("there is no answer", ({ result }: World) => {
  expect(result.stdout).toBe("")
})

Then("the reason contains {string}", ({ result }: World, text: string) => {
  expect(result.stderr).toContain(text)
})

Then("the reason is that {reason}", ({ result }: World, reason: RegExp) => {
  expect(result.stderr).toMatch(reason)
})

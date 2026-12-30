import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { makeMachine, type Program, type Result } from "./machine.js"

vi.setConfig({ testTimeout: 60_000 })

const runtimes = ["node", "bun", "deno"] as const
const greetings = { bun: "Hello from Bun\n", deno: "Hello from Deno\n", node: "Hello from Node.js\n" }

/** The command that runs the executable on each runtime. The one for Node.js chooses no runtime. */
const commands = {
  bun: "bun --bun pathable-git",
  deno: "deno run -A npm:@pathableai/git/pathable-git",
  node: "pathable-git"
}

/**
 * How a caller starts each command directly. `npx bun` would download Bun instead of using the machine's, so npm runs
 * the whole command with `-c`.
 */
const direct = {
  "npm exec": (command: string) => `npm exec -c '${command}'`,
  npx: (command: string) => `npx -c '${command}'`,
  "pnpm exec": (command: string) => `pnpm exec ${command}`
}

/** npm runs on Node.js. pnpm does not, so its applications have Node.js only when the command runs on it. */
const managerPrograms: Readonly<Record<"npm" | "pnpm", readonly Program[]>> = {
  npm: ["npm", "npx", "node"],
  pnpm: ["pnpm"]
}

const machine = makeMachine()
const applications = { npm: "", older: "", pnpm: "" }
const installations: Record<"npm" | "pnpm", Result | undefined> = { npm: undefined, pnpm: undefined }

/**
 * Stops the file unless each package manager can start each runtime. Without this, a test marked `.fails` would count a
 * runtime that cannot start as the failure it expects.
 */
const requireRuntimes = async () => {
  await Promise.all((["npm", "pnpm"] as const).flatMap((manager) =>
    runtimes.map(async (runtime) => {
      const command = direct[manager === "npm" ? "npm exec" : "pnpm exec"](`${runtime} --version`)
      const result = await machine.run(applications[manager], [...managerPrograms[manager], runtime], command)
      if (result.status !== 0) throw new Error(`"${command}" does not start ${runtime}: ${result.stderr}`)
    })
  ))
}

beforeAll(async () => {
  const [newer, older] = await Promise.all([machine.pack("7.3.1"), machine.pack("7.2.0")])
  applications.npm = machine.createApplication("npm", newer, commands)
  applications.pnpm = machine.createApplication("pnpm", newer, commands)
  applications.older = machine.createApplication("older", older, commands)
  const [npm, pnpm] = await Promise.all([
    machine.run(applications.npm, ["npm", "node"], "npm install"),
    machine.run(applications.pnpm, ["pnpm", "node"], "pnpm install"),
    machine.run(applications.older, ["pnpm", "node"], "pnpm install")
  ])
  Object.assign(installations, { npm, pnpm })
  await requireRuntimes()
}, 180_000)

afterAll(() => {
  machine.remove()
})

test.for(["npm", "pnpm"] as const)("GIT-CLI-001.11: %s installs an application that lists the package", (manager) => {
  expect(installations[manager]).toMatchObject({ status: 0 })
})

describe.for(runtimes)("on %s", (runtime) => {
  const ask = (application: string, request: string) =>
    machine.run(application, ["pnpm", runtime], `${direct["pnpm exec"](commands[runtime])} ${request}`)

  test.concurrent.fails.for(["npm", "pnpm"] as const)(
    "GIT-CLI-001.1, GIT-CLI-001.3, GIT-CLI-001.9: a script that %s runs is handled on the runtime it chooses",
    async (manager) => {
      const available = [...managerPrograms[manager], runtime]
      const result = await machine.run(applications[manager], available, `${manager} run --silent ${runtime}`)
      expect(result).toMatchObject({ status: 0, stdout: greetings[runtime] })
    }
  )

  test.concurrent.fails.for([["npm exec", "npm"], ["npx", "npm"], ["pnpm exec", "pnpm"]] as const)(
    "GIT-CLI-001.2, GIT-CLI-001.3, GIT-CLI-001.9: a command that %s starts is handled on the runtime it chooses",
    async ([way, manager]) => {
      const available = [...managerPrograms[manager], runtime]
      const result = await machine.run(applications[manager], available, direct[way](commands[runtime]))
      expect(result).toMatchObject({ status: 0, stdout: greetings[runtime] })
    }
  )

  test.concurrent.fails("GIT-CLI-001.4: it reports the version that each application installed", async () => {
    const results = await Promise.all([ask(applications.pnpm, "--version"), ask(applications.older, "--version")])
    expect(results.map(({ stdout }) => stdout)).toEqual(["pathable-git v7.3.1\n", "pathable-git v7.2.0\n"])
  })

  describe.for(["not-a-question", "--not-an-option"])("asked for %s", (request) => {
    test.concurrent.fails("GIT-CLI-001.6: it ends with a non-zero exit status", async () => {
      const { status } = await ask(applications.pnpm, request)
      expect(status).toBeGreaterThan(0)
    })

    test.concurrent.fails("GIT-CLI-001.7, GIT-CLI-001.8: it says why, on standard error only", async () => {
      const { stderr, stdout } = await ask(applications.pnpm, request)
      expect({ stderr, stdout }).toEqual({ stderr: expect.stringContaining(request) as string, stdout: "" })
    })
  })
})

test.fails("GIT-CLI-001.10: a command that chooses no runtime runs on Node.js, also beside Bun and Deno", async () => {
  const result = await machine.run(applications.pnpm, ["pnpm", ...runtimes], direct["pnpm exec"](commands.node))
  expect(result).toMatchObject({ status: 0, stdout: greetings.node })
})

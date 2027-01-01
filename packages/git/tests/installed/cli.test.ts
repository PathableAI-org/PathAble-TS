import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { makeMachine, type Result, type Runtime } from "./machine.js"

vi.setConfig({ testTimeout: 60_000 })

/** The command that runs the executable on each runtime. The one for Node.js chooses no runtime. */
const commands: Readonly<Record<Runtime, string>> = {
  bun: "bun --bun pathable-git",
  deno: "deno run -A npm:@pathableai/git/pathable-git",
  node: "pathable-git"
}

/** What the version output calls each runtime. */
const names: Readonly<Record<Runtime, string>> = { bun: "Bun", deno: "Deno", node: "Node.js" }

/** An application's scripts, each named after its runtime. They ask for the version, which needs no repository. */
const scripts = Object.fromEntries(
  Object.entries(commands).map(([runtime, command]) => [runtime, `${command} --version`])
)

/** How a caller starts a command directly, and the application it does that in. */
const direct = {
  "npm exec": { application: "npm", start: (command: string) => `npm exec -c '${command}'` },
  // `npx bun` would download Bun instead of using the machine's, so npm runs the whole command with `-c`.
  npx: { application: "npm", start: (command: string) => `npx -c '${command}'` },
  "pnpm exec": { application: "pnpm", start: (command: string) => `pnpm exec ${command}` }
} as const

const managers = ["npm", "pnpm"] as const
const ways = ["npm exec", "npx", "pnpm exec"] as const

const machine = makeMachine()
const applications = { npm: "", older: "", pnpm: "" }
const installations: Record<"npm" | "pnpm", Result | undefined> = { npm: undefined, pnpm: undefined }

const runDirectly = (way: keyof typeof direct, runtime: Runtime, command: string) =>
  machine.run(applications[direct[way].application], runtime, direct[way].start(command))

/**
 * Stops the file unless each package manager can start each runtime, so that a machine that cannot is not taken for a
 * fault in the executable.
 */
const requireRuntimes = async () => {
  await Promise.all(ways.flatMap((way) =>
    (["node", "bun", "deno"] as const).map(async (runtime) => {
      const { status, stderr } = await runDirectly(way, runtime, `${runtime} --version`)
      if (status !== 0) throw new Error(`${way} does not start ${runtime}: ${stderr}`)
    })
  ))
}

beforeAll(async () => {
  const [newer, older] = await Promise.all([machine.pack("7.3.1"), machine.pack("7.2.0")])
  applications.npm = machine.createApplication("npm", newer, scripts)
  applications.pnpm = machine.createApplication("pnpm", newer, scripts)
  applications.older = machine.createApplication("older", older, scripts)
  const [npm, pnpm] = await Promise.all([
    machine.run(applications.npm, "node", "npm install"),
    machine.run(applications.pnpm, "node", "pnpm install"),
    machine.run(applications.older, "node", "pnpm install")
  ])
  Object.assign(installations, { npm, pnpm })
  await requireRuntimes()
}, 180_000)

afterAll(() => {
  machine.remove()
})

test.for(managers)("GIT-CLI-001.11: %s installs an application that lists the package", (manager) => {
  expect(installations[manager]).toMatchObject({ status: 0 })
})

/** The command succeeded, and its version output names the runtime. */
const handledOn = (runtime: Runtime) => ({ status: 0, stdout: expect.stringContaining(names[runtime]) as string })

describe("a command that chooses no runtime", () => {
  test.concurrent.for(managers)(
    "GIT-CLI-001.1, GIT-CLI-001.3, GIT-CLI-001.10: is handled on Node.js from a script that %s runs",
    async (manager) => {
      expect(await machine.run(applications[manager], "node", `${manager} run node`)).toMatchObject(handledOn("node"))
    }
  )

  test.concurrent.for(ways)(
    "GIT-CLI-001.2, GIT-CLI-001.3, GIT-CLI-001.10: is handled on Node.js through %s",
    async (way) => {
      expect(await runDirectly(way, "node", `${commands.node} --version`)).toMatchObject(handledOn("node"))
    }
  )
})

describe.for(["bun", "deno"] as const)("a command that chooses %s", (runtime) => {
  test.concurrent.for(managers)(
    "GIT-CLI-001.1, GIT-CLI-001.3, GIT-CLI-001.9: is handled on it from a script that %s runs",
    async (manager) => {
      expect(await machine.run(applications[manager], runtime, `${manager} run ${runtime}`)).toMatchObject(
        handledOn(runtime)
      )
    }
  )

  test.concurrent.for(ways)(
    "GIT-CLI-001.2, GIT-CLI-001.3, GIT-CLI-001.9: is handled on it through %s",
    async (way) => {
      expect(await runDirectly(way, runtime, `${commands[runtime]} --version`)).toMatchObject(handledOn(runtime))
    }
  )
})

describe.for(["node", "bun", "deno"] as const)("on %s", (runtime) => {
  const ask = (application: string, request: string) =>
    machine.run(application, runtime, direct["pnpm exec"].start(`${commands[runtime]} ${request}`))

  test.concurrent("GIT-CLI-001.4: it reports the version that each application installed", async () => {
    const results = await Promise.all([ask(applications.pnpm, "--version"), ask(applications.older, "--version")])
    expect(results).toMatchObject([
      { stdout: expect.stringContaining("7.3.1") as string },
      { stdout: expect.stringContaining("7.2.0") as string }
    ])
  })

  /** The command failed, and standard error gives the system's reason. */
  const notWritten = (reason: RegExp) => ({
    status: expect.toSatisfy((status) => typeof status === "number" && status > 0) as number,
    stderr: expect.stringMatching(reason) as string
  })

  test.concurrent("GIT-CLI-001.6, GIT-CLI-001.7: it fails and says why when the disk is full", async () => {
    expect(await ask(applications.pnpm, "version > /dev/full")).toMatchObject(notWritten(/no space left/i))
  })

  test.concurrent("GIT-CLI-001.6, GIT-CLI-001.7: it fails and says why when only part of the answer fits", async () => {
    const file = `cut-off-${runtime}`
    // The limit is far smaller than the completion script. Ignoring the signal turns it into a failed write.
    const result = await machine.run(
      applications.pnpm,
      runtime,
      `trap '' XFSZ; ulimit -f 1; ${direct["pnpm exec"].start(`${commands[runtime]} --completions bash`)} > ${file}`
    )
    expect(readFileSync(join(applications.pnpm, file), "utf8")).not.toBe("")
    expect(result).toMatchObject(notWritten(/too large/i))
  })

  test.concurrent("GIT-CLI-001.6, GIT-CLI-001.7: it fails and says why when the reader of its answer has stopped", async () => {
    const command = direct["pnpm exec"].start(`${commands[runtime]} version`)
    // The command waits for the line that the reader sends just after it closes its end of the pipe. The shell's own
    // status is the reader's, so the command's goes to standard error, after its reason.
    const pipe = `reader-${runtime}`
    const result = await machine.run(
      applications.pnpm,
      runtime,
      `mkfifo ${pipe}; { read -r _ < ${pipe}; ${command}; echo "status $?" >&2; } | { exec <&-; echo gone > ${pipe}; }`
    )
    expect(result.stderr).toMatch(/broken pipe|EPIPE/i)
    expect(result.stderr).toMatch(/^status [1-9]\d*$/m)
  })

  // Effect's command line has a `--wizard` option of its own, which the executable must not offer: cancelled, it succeeds.
  describe.for(["not-a-question", "--not-an-option", "--wizard"])("asked for %s", (request) => {
    test.concurrent("GIT-CLI-001.5, GIT-CLI-001.6: it fails, and an answered request does not", async () => {
      const [answered, refused] = await Promise.all([
        ask(applications.pnpm, "--version"),
        ask(applications.pnpm, request)
      ])
      expect({ answered: answered.status, refused: refused.status }).toEqual({
        answered: 0,
        refused: expect.toSatisfy((status) => typeof status === "number" && status > 0) as number
      })
    })

    test.concurrent("GIT-CLI-001.7, GIT-CLI-001.8: it says why, on standard error only", async () => {
      const { stderr, stdout } = await ask(applications.pnpm, request)
      expect({ stderr, stdout }).toEqual({ stderr: expect.stringContaining(request) as string, stdout: "" })
    })
  })
})

test("GIT-CLI-001.6, GIT-CLI-001.7, GIT-CLI-001.8: a request that fails for an unexpected reason says why on standard error only", async () => {
  // Without a permission, Deno fails inside the executable, where nothing expects it.
  const command = "deno run --no-prompt npm:@pathableai/git/pathable-git --version"
  const { status, stderr, stdout } = await runDirectly("pnpm exec", "deno", command)
  expect({ status, stderr, stdout }).toEqual({
    status: 1,
    stderr: expect.stringContaining("NotCapable") as string,
    stdout: ""
  })
})

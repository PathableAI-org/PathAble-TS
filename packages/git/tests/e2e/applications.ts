import { makeMachine, type Result, type Runtime } from "./machine.js"

type Manager = "npm" | "pnpm"

/** An application on the machine that has installed the package. */
interface Application {
  readonly folder: string
}

/** The scripts of every application, each under its own text. */
const scripts = Object.fromEntries(
  ["pathable-git", "bun --bun pathable-git", "deno run -A npm:@pathableai/git/pathable-git"].map((command) => [
    `${command} --version`,
    `${command} --version`
  ])
)

// The scenarios of a feature file share one machine and its applications, because an installation is slow.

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

const installOnce = once(async (name: `${Manager} ${string}`): Promise<Application> => {
  const [manager, version] = name.split(" ") as [Manager, string]
  const folder = machine.createApplication(manager, await pack(version), scripts)
  const { status, stderr, stdout } = await machine.run(folder, "node", `${manager} install`)
  if (status !== 0) throw new Error(`${manager} install failed: ${stdout}${stderr}`)
  return { folder }
})

/** Installs the built package, as the given version, in an application of its own. Fails when the installation does. */
const install = (manager: Manager, version: string) => installOnce(`${manager} ${version}`)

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
    const { folder } = await install(manager, "7.3.1")
    const { status, stderr } = await machine.run(folder, runtime, command)
    if (status !== 0) throw new Error(`The machine does not run ${command}: ${stderr}`)
  }))
})

/** Runs a shell command in the application's folder, where only `runtime` works. */
const runIn = (application: Application, runtime: Runtime, command: string): Promise<Result> =>
  machine.run(application.folder, runtime, command)

const removeApplications = () => {
  machine.remove()
}

export { type Application, install, type Manager, removeApplications, requireRuntime, runIn }

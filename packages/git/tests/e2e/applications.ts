import { exec, executable, manager, runtime } from "./environment.js"
import { makeMachine, type Result } from "./machine.js"

/** An application on the machine that has installed the package. */
interface Application {
  readonly folder: string
}

/** The script of every application. It asks for the version. */
const script = { name: "ask", line: `${executable} --version` }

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

/**
 * Installs the built package, as the given version, in an application of its own. Fails when the installation does, or
 * when the package manager cannot start the runtime there, so that neither is taken for a fault in the executable.
 */
const install = once(async (version: string): Promise<Application> => {
  const folder = machine.createApplication(await machine.pack(version), { [script.name]: script.line })
  const installed = await machine.install(folder)
  if (installed.status !== 0) throw new Error(`${manager} install failed: ${installed.stdout}${installed.stderr}`)
  const started = await machine.run(folder, exec(`${runtime} --version`))
  if (started.status !== 0) throw new Error(`${manager} does not start ${runtime}: ${started.stderr}`)
  return { folder }
})

/** Runs a shell command in a folder on the machine. */
const runIn = (folder: string, command: string): Promise<Result> => machine.run(folder, command)

const removeApplications = () => {
  machine.remove()
}

export { type Application, install, removeApplications, runIn, script }

import { QuickPickleWorld, setWorldConstructor } from "quickpickle"
import type { Application } from "./applications.js"
import type { Result, Runtime } from "./machine.js"
import type { Repository } from "./repository.js"

/** Returns a part of the scenario's state, or fails when no step has set it. */
const present = <Value>(value: Value | undefined, name: string): Value => {
  if (value === undefined) throw new Error(`No step has set the scenario's ${name} yet`)
  return value
}

/** What the steps of one scenario share. */
export class World extends QuickPickleWorld {
  /** The number of commits so far that changed a file, so that each gives it content it never had. */
  changesCommitted = 0
  /** Whether a `Then` step compared an outcome. */
  compared = false
  outcome: object = {}
  #application: Application | undefined
  #repository: Repository | undefined
  #result: Result | undefined
  #runtime: Runtime | undefined

  get application(): Application {
    return present(this.#application, "application")
  }

  set application(application: Application) {
    this.#application = application
  }

  get repository(): Repository {
    return present(this.#repository, "repository")
  }

  set repository(repository: Repository) {
    this.#repository = repository
  }

  /** How the command that a caller ran ended. */
  get result(): Result {
    return present(this.#result, "result")
  }

  set result(result: Result) {
    this.#result = result
  }

  /** The one runtime that works. */
  get runtime(): Runtime {
    return present(this.#runtime, "runtime")
  }

  set runtime(runtime: Runtime) {
    this.#runtime = runtime
  }
}

setWorldConstructor(World)

// The package's entry point also loads its Redis client, which the executable does not use.
import * as DenoRuntime from "@effect/platform-deno/DenoRuntime"
import * as DenoServices from "@effect/platform-deno/DenoServices"

/** The Effect services that the executable uses on Deno. */
export const layer = DenoServices.layer

/** What the version output calls this runtime. */
export const name = "Deno"

/** Runs the executable's effect on Deno and sets the exit status. */
export const runMain = DenoRuntime.runMain

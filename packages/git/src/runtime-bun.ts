// The package's entry point also loads its Redis module, which refers to a `bun` module that the bundle cannot include.
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"

/** The Effect services that the executable uses on Bun. */
export const layer = BunServices.layer

/** What the version output calls this runtime. */
export const name = "Bun"

/** Runs the executable's effect on Bun and sets the exit status. */
export const runMain = BunRuntime.runMain

// The package's entry point also loads its Redis client, which the executable does not use.
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as NodeServices from "@effect/platform-node/NodeServices"

/** The Effect services that the executable uses on Node.js. */
export const layer = NodeServices.layer

/** What the version output calls this runtime. */
export const name = "Node.js"

/** Runs the executable's effect on Node.js and sets the exit status. */
export const runMain = NodeRuntime.runMain

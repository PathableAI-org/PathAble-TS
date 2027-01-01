import { Effect } from "effect"
import type { Git } from "../git.js"
import type { Settings } from "../settings.js"

/** Builds the `run` method of the `Git` service, which uses `_settings` wherever no override applies. */
export const makeRun = (_settings: Settings): Effect.Effect<Git["Service"]["run"]> =>
  Effect.succeed(() => Effect.die(new Error("git.run is not implemented")))

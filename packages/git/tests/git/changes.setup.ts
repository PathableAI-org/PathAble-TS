import * as NodeServices from "@effect/platform-node/NodeServices"
import { Effect } from "effect"
import { lstatSync, readdirSync, readFileSync, readlinkSync } from "node:fs"
import { type ChangesOptions, makeChanges } from "../../src/git/changes.js"
import { Git } from "../../src/index.js"
import { layer } from "./setup.js"

/** Calls `changes` on a given `run`. Every test calls it here, so that a change to how it is built touches one place. */
export const changesWith = (run: Git["Service"]["run"], options?: ChangesOptions) =>
  makeChanges(run)(options).pipe(Effect.provide(NodeServices.layer))

/** Does something with the real `run`, in a folder. */
export const withRun = <A, E, R>(folder: string, use: (run: Git["Service"]["run"]) => Effect.Effect<A, E, R>) =>
  Git.use(({ run }) => use(run)).pipe(Effect.provide(layer({ folder })))

/** Asks the real Git which paths changed in a folder. */
export const changes = (folder: string, options?: ChangesOptions) => withRun(folder, (run) => changesWith(run, options))

/** Every valid combination of options. In them, `main` and `topic` are branches, and `topic` is the current one. */
export const combinations = [
  { title: "no options", options: {} },
  { title: "uncommitted", options: { uncommitted: true } },
  { title: "from", options: { from: "main" } },
  { title: "from and uncommitted", options: { from: "main", uncommitted: true } },
  { title: "from and mergeBase", options: { from: "main", mergeBase: true } },
  { title: "from, mergeBase and uncommitted", options: { from: "main", mergeBase: true, uncommitted: true } },
  { title: "from and to", options: { from: "topic", to: "main" } },
  { title: "from, to and mergeBase", options: { from: "topic", to: "main", mergeBase: true } }
] as const satisfies readonly { readonly title: string; readonly options: ChangesOptions }[]

/**
 * Every file under a folder, `.git` included, with its kind, its permissions and its content. Names are read as bytes,
 * because a name need not be valid text.
 */
export const readAll = (folder: string | Buffer): readonly { readonly mode: number; readonly name: string }[] =>
  readdirSync(folder, { encoding: "buffer" }).flatMap((name) => {
    const path = Buffer.concat([Buffer.from(folder), Buffer.from("/"), name])
    const found = lstatSync(path)
    const content = found.isSymbolicLink() ? readlinkSync(path) : found.isFile() ? readFileSync(path, "latin1") : ""
    const inside = found.isDirectory() ? readAll(path) : []
    return [{ content, mode: found.mode, name: path.toString("latin1") }, ...inside]
  })

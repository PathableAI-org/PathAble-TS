import { Effect, type FileSystem, type Path } from "effect"
import type { GitError } from "../errors.js"
import type { Git } from "../git.js"

/**
 * Which two states to compare. Without any of these, it is the current commit with the uncommitted changes, or when there
 * are none, the commit before the current one with the current one. Options that contradict each other do not compile.
 */
export type ChangesOptions =
  | {
    readonly from?: undefined
    readonly to?: undefined
    readonly mergeBase?: undefined
    /** Compare with the uncommitted changes, also when there are none. */
    readonly uncommitted?: boolean | undefined
  }
  | {
    /** The name of the commit to compare from. */
    readonly from: string
    readonly to?: undefined
    /** Compare from the commit where the two sides split, instead of from `from` itself. */
    readonly mergeBase?: boolean | undefined
    /** Compare with the uncommitted changes, instead of with the current commit. */
    readonly uncommitted?: boolean | undefined
  }
  | {
    /** The name of the commit to compare from. */
    readonly from: string
    /** The name of the commit to compare with. */
    readonly to: string
    /** Compare from the commit where the two sides split, instead of from `from` itself. */
    readonly mergeBase?: boolean | undefined
    readonly uncommitted?: undefined
  }

/** One side of a comparison: a commit with its full ID, the folder as it is now, or nothing at all. */
export type ComparedState =
  | { readonly _tag: "Commit"; readonly id: string }
  | { readonly _tag: "Uncommitted" }
  | { readonly _tag: "Empty" }

/** A path at which the two states differ. */
export interface Change {
  readonly path: string
  readonly change: "added" | "deleted" | "modified" | "type-changed"
}

/** What was compared, and every path at which the two states differ. */
export interface Comparison {
  readonly before: ComparedState
  readonly after: ComparedState
  readonly changes: readonly Change[]
}

/**
 * Builds the `changes` method of the `Git` service, which asks Git everything through `_run`. The effect needs the file
 * system for a temporary copy of Git's index.
 */
export const makeChanges =
  (_run: Git["Service"]["run"]) =>
  (
    _options: ChangesOptions = {}
  ): Effect.Effect<Comparison, GitError, FileSystem.FileSystem | Path.Path> =>
    Effect.die(new Error("git.changes is not implemented"))

import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { GitError } from "../../src/errors.js"
import { makeChanges } from "../../src/git/changes.js"
import { testRun } from "./test-run.js"

// The first test of `changes`, to show how `testRun` is used. It says nothing about a later call that fails alone: once
// `changes` is built, answer its other calls and fail one of them at a time.
it.effect.prop(
  "git.changes fails with the reason of run when every call of run fails",
  [GitError.fields.reason],
  ([reason]) =>
    Effect.gen(function*() {
      const { calls, run } = testRun(() => Effect.fail(new GitError({ method: "run", reason })))
      const error = yield* Effect.flip(makeChanges(run)())
      expect(error).toStrictEqual(new GitError({ method: "changes", reason }))
      expect(calls).not.toHaveLength(0)
    }),
  { fails: true }
)

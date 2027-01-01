import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { GitError } from "../../src/errors.js"
import { makeChanges } from "../../src/git/changes.js"
import { testRun } from "./test-run.js"

it.effect.prop(
  "git.changes fails with the reason of a run that failed",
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

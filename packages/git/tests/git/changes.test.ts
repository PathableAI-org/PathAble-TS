import { expectTypeOf, it } from "@effect/vitest"
import type { ChangesOptions } from "../../src/git/changes.js"

it("git.changes takes each valid combination of options, and none that contradicts itself", () => {
  const from = "main"
  const to = "topic"
  expectTypeOf({}).toExtend<ChangesOptions>()
  expectTypeOf({ uncommitted: true }).toExtend<ChangesOptions>()
  expectTypeOf({ from }).toExtend<ChangesOptions>()
  expectTypeOf({ from, uncommitted: true }).toExtend<ChangesOptions>()
  expectTypeOf({ from, mergeBase: true }).toExtend<ChangesOptions>()
  expectTypeOf({ from, mergeBase: true, uncommitted: true }).toExtend<ChangesOptions>()
  expectTypeOf({ from, to }).toExtend<ChangesOptions>()
  expectTypeOf({ from, mergeBase: true, to }).toExtend<ChangesOptions>()
  expectTypeOf({ to }).not.toExtend<ChangesOptions>()
  expectTypeOf({ to, uncommitted: true }).not.toExtend<ChangesOptions>()
  expectTypeOf({ mergeBase: true }).not.toExtend<ChangesOptions>()
  expectTypeOf({ mergeBase: true, uncommitted: true }).not.toExtend<ChangesOptions>()
  expectTypeOf({ from, to, uncommitted: true }).not.toExtend<ChangesOptions>()
})

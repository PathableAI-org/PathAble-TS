import { expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { IncompleteHistory, NoSharedHistory, SeveralBranchPoints } from "../../src/errors.js"
import { changes } from "./changes.setup.js"
import { branchPoints, create, GeneratedHistory, type History } from "./generated-history.js"
import { git } from "./setup.js"

const options = { arbitrary: { runs: 100 }, timeout: 120_000 }

/** The order of the branch points is left open. */
const sortPoints = (reason: unknown) =>
  Schema.is(SeveralBranchPoints)(reason)
    ? new SeveralBranchPoints({ branchPoints: [...reason.branchPoints].sort(), commits: reason.commits })
    : reason

/**
 * What `changes` finds between two commits: the ID of their branch point, or why there is none to use. The second is
 * named, or is the current commit when the uncommitted changes are asked for.
 */
const find = ({ path }: History, from: number, to: number, uncommitted: boolean) => {
  const [first, second] = [`commit-${String(from)}`, `commit-${String(to)}`]
  if (uncommitted) git(path, "symbolic-ref", "HEAD", `refs/heads/${second}`)
  return changes(path, { from: first, mergeBase: true, ...uncommitted ? { uncommitted } : { to: second } }).pipe(
    Effect.match({ onFailure: ({ reason }) => sortPoints(reason), onSuccess: ({ before }) => before })
  )
}

/** What is right to find between two commits. When two reasons to fail apply, either is right. */
const right = (history: History, from: number, to: number) => {
  const { points, uncertain } = branchPoints(history, from, to)
  const idOf = (commit: number) => history.ids[commit] ?? ""
  const commits = [idOf(from), idOf(to)] as const
  const ids = points.map(idOf).sort()
  const several = ids.length > 1 ? [new SeveralBranchPoints({ branchPoints: ids, commits })] : []
  if (uncertain) return [new IncompleteHistory(), ...several]
  if (ids.length === 0) return [new NoSharedHistory({ commits })]
  return ids.length === 1 ? [{ _tag: "Commit", id: ids[0] }] : several
}

// Not marked as an expected failure, because that mark would hide a mistake in the helper.
it.effect.prop(
  "the helper creates the history that was generated",
  [GeneratedHistory],
  ([generated]) =>
    Effect.sync(() => {
      const { ids, parents, path } = create(generated)
      const shown = ids.map((id) => git(path, "log", "--max-count=1", "--format=%P", id).trim())
      expect(shown).toStrictEqual(parents.map((each) => each.map((parent) => ids[parent]).join(" ")))
    }),
  { ...options, arbitrary: { runs: 20 } }
)

it.effect.prop(
  "git.changes compares from the branch point, and fails when there is none, when there are several or when it is uncertain",
  [GeneratedHistory, Schema.Boolean, Schema.Boolean],
  ([generated, newestFirst, uncommitted]) =>
    Effect.gen(function*() {
      const history = create(generated)
      const [older, newer] = [generated.length - 2, generated.length - 1]
      const [from, to] = newestFirst ? [newer, older] : [older, newer]
      expect(right(history, from, to)).toContainEqual(yield* find(history, from, to, uncommitted))
    }),
  { ...options, fails: true }
)

// The generator seldom makes the next ones.

it.effect.each([{ uncommitted: false }, { uncommitted: true }])(
  "git.changes names every branch point when there are several, asked with uncommitted: $uncommitted",
  ({ uncommitted }) =>
    Effect.gen(function*() {
      const whole = { cut: false }
      // Two commits after the first, and two merges of both.
      const history = create([
        { ...whole, parents: [1] },
        { ...whole, parents: [1] },
        { ...whole, parents: [2] },
        { ...whole, parents: [1, 2] },
        { ...whole, parents: [2, 3] }
      ])
      const [, one = "", two = "", from = "", to = ""] = history.ids
      expect(yield* find(history, 3, 4, uncommitted)).toStrictEqual(
        new SeveralBranchPoints({ branchPoints: [one, two].sort(), commits: [from, to] })
      )
    }),
  { fails: true }
)

it.effect.fails("git.changes finds the branch point in a clone that lacks only older commits", () =>
  Effect.gen(function*() {
    // The commits split at the third, and the second is the oldest that the clone holds.
    const history = create([
      { cut: false, parents: [1] },
      { cut: true, parents: [1] },
      { cut: false, parents: [1] },
      { cut: false, parents: [1] },
      { cut: false, parents: [2] }
    ])
    expect(yield* find(history, 3, 4, false)).toStrictEqual({ _tag: "Commit", id: history.ids[2] })
  }))

it.effect.fails("git.changes finds no shared history between two complete histories", () =>
  Effect.gen(function*() {
    // The second has no parent either, because the third before it does not exist.
    const history = create([
      { cut: false, parents: [1] },
      { cut: false, parents: [3] },
      { cut: false, parents: [2] },
      { cut: false, parents: [2] }
    ])
    const [, , from = "", to = ""] = history.ids
    expect(yield* find(history, 2, 3, false)).toStrictEqual(new NoSharedHistory({ commits: [from, to] }))
  }))

it.effect.fails("git.changes does not trust a branch point when the clone may lack a later one", () =>
  Effect.gen(function*() {
    // Both sides hold the first commit. One also holds the third, whose parents are missing.
    const history = create([
      { cut: false, parents: [1] },
      { cut: false, parents: [1] },
      { cut: true, parents: [1] },
      { cut: false, parents: [1, 3] },
      { cut: false, parents: [3] }
    ])
    expect(yield* find(history, 3, 4, false)).toStrictEqual(new IncompleteHistory())
  }))

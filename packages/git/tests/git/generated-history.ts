import { Schema } from "effect"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { folder, git, gitWith } from "./setup.js"

/**
 * Commits from the oldest to the newest. Each says how many commits before it its parents are, and one that would be
 * before the oldest is left out.
 */
export const GeneratedHistory = Schema.Array(Schema.Struct({
  parents: Schema.Array(Schema.Literals([1, 2, 3])).check(Schema.isMinLength(1), Schema.isMaxLength(3)),
  /** The repository lacks the parents, as a clone that was limited to the newest commits does. */
  cut: Schema.Boolean
})).check(Schema.isMinLength(5), Schema.isMaxLength(10))

let created = 0

/** Creates a repository with this history, in which every commit has a branch: `commit-0`, `commit-1` and so on. */
export const create = (history: typeof GeneratedHistory.Type) => {
  const all = history.map(({ parents }, index) =>
    [...new Set(parents)].map((back) => index - back).filter((parent) => parent >= 0)
  )
  const lacking = new Set(
    [...history.keys()].filter((index) => history[index]?.cut === true && all[index]?.length !== 0)
  )
  const parents = all.map((each, index) => lacking.has(index) ? [] : each)
  created += 1
  const path = folder(`history-${String(created)}`)
  git(path, "init", "--quiet")
  const commits = all.map((each, index) =>
    [
      `commit refs/heads/commit-${String(index)}\nmark :${String(index + 1)}\n`,
      "committer Someone <someone@example.com> 1 +0000\n",
      `data ${String(String(index).length)}\n${String(index)}\n`,
      ...each.map((parent, place) => `${place === 0 ? "from" : "merge"} :${String(parent + 1)}\n`),
      `get-mark :${String(index + 1)}\n`
    ].join("")
  )
  const ids = gitWith(commits.join(""), path, "fast-import", "--quiet").trim().split("\n")
  // This is the file in which a clone keeps the commits whose parents it lacks.
  if (lacking.size > 0) {
    writeFileSync(join(path, ".git/shallow"), [...lacking].map((index) => `${ids[index] ?? ""}\n`).sort().join(""))
  }
  return { ids, lacking, parents, path }
}

export type History = ReturnType<typeof create>

/** A commit and everything that the repository shows before it. */
const past = (history: History, commit: number): ReadonlySet<number> =>
  new Set([commit, ...(history.parents[commit] ?? []).flatMap((parent) => [...past(history, parent)])])

/**
 * The branch points of two commits, and whether they are uncertain, both as the glossary defines them. Git is not asked.
 */
export const branchPoints = (history: History, one: number, other: number) => {
  const [left, right] = [past(history, one), past(history, other)]
  const shared = [...left].filter((commit) => right.has(commit))
  const points = shared.filter((commit) =>
    !shared.some((later) => later !== commit && past(history, later).has(commit))
  )
  /** Whether a parent is missing in the two histories, outside the history of a branch point. */
  const lacksParent = (known: ReadonlySet<number>) =>
    [...left, ...right].some((commit) => history.lacking.has(commit) && !known.has(commit))
  const uncertain = points.length === 0
    ? lacksParent(new Set())
    : points.some((point) => point !== one && point !== other && lacksParent(past(history, point)))
  return { points, uncertain }
}

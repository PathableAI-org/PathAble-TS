import { Schema } from "effect"
import { appendFileSync, chmodSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Change, ChangesOptions, Comparison } from "../../src/git/changes.js"
import { folder, git, gitWith } from "./setup.js"

/** What a repository holds at a path. */
const Entry = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("file"),
    // The long one is alike enough to itself for Git to take a deletion and an addition for a move.
    content: Schema.Literals(["1", "2", "a longer text\nwith lines\nto find again\n"]),
    executable: Schema.Boolean
  }),
  Schema.Struct({ kind: Schema.Literal("link"), content: Schema.Literals(["a", "missing"]) })
])
export type Entry = typeof Entry.Type

/** The one place whose name the repository ignores. */
const ignored = "notes.log"

/** Names that are hard to quote, to sort or to tell from an option or a pattern. */
const Name = Schema.Literals([
  "a",
  "a-b",
  "é",
  "with space",
  "line\nbreak",
  "\"quoted\"",
  "back\\slash",
  "-x",
  "*",
  ":(top)x",
  "\ufeffmark",
  // What a decoder puts in place of bytes that are not valid, here as a valid name.
  "\ufffd",
  // As UTF-16, which is how JavaScript compares text, these two sort the other way round.
  "\uff5e",
  "😀",
  "sub/deep/c",
  ignored
])

/** What is at a place: nothing, an entry, or a folder that holds one. */
const Content = Schema.Union([Schema.Literal("nothing"), Entry, Schema.Struct({ child: Entry })])
/** What happens to a place from one state to the next. */
const Step = Schema.Union([Schema.Literal("same"), Schema.Literal("edited"), Content])
const Place = Schema.Struct({ base: Content, main: Step, topic: Step, staged: Step, folder: Step })

/**
 * A repository in five states. The branches `main` and `topic` split at `base`, and `topic` is checked out. `staged`
 * starts from `topic`, and `folder` from `staged`.
 */
export const GeneratedRepository = Schema.Struct({
  places: Schema.Array(Schema.Tuple([Name, Place])).check(Schema.isMinLength(3), Schema.isMaxLength(6)),
  /** Leaves `staged` and `folder` as `topic` is. By chance that would be rare. */
  clean: Schema.Boolean,
  /** Makes settings that change how Git shows changes, and must not change the answer. */
  displaySettings: Schema.Boolean
})
type GeneratedRepository = typeof GeneratedRepository.Type

type Entries = ReadonlyMap<string, Entry>

const edited = (entry: Entry): Entry =>
  entry.kind === "link"
    ? { ...entry, content: entry.content === "a" ? "missing" : "a" }
    : { ...entry, content: entry.content === "1" ? "2" : "1" }

/** What one step leaves at a place, which is at most one entry. */
const take = (entries: Entries, name: string, step: typeof Step.Type): Entries => {
  const child = `${name}/child`
  if (step === "nothing") return new Map()
  if (typeof step === "object") return new Map(["child" in step ? [child, step.child] : [name, step]])
  const kept = [...entries].filter(([path]) => path === name || path === child)
  return new Map(step === "same" ? kept : kept.map(([path, entry]) => [path, edited(entry)]))
}

const toStates = ({ clean, places }: GeneratedRepository) => {
  // A name that comes twice counts once.
  const unique = [...new Map(places)]
  const step = (entries: Entries, state: keyof typeof Place.Type): Entries =>
    new Map(unique.flatMap(([name, place]) => [...take(entries, name, place[state])]))
  const base = step(new Map(), "base")
  const main = step(base, "main")
  const topic = step(base, "topic")
  const staged = clean ? topic : step(topic, "staged")
  const inFolder = clean ? topic : step(staged, "folder")
  // What a commit of everything in the folder would hold: an ignored path only if Git tracks it.
  const current: Entries = new Map([...inFolder].filter(([path]) => staged.has(path) || !path.startsWith(ignored)))
  return { base, current, folder: inFolder, main, staged, topic }
}

/** The mode that Git stores for an entry. */
export const mode = (entry: Entry) => entry.kind === "link" ? "120000" : entry.executable ? "100755" : "100644"

/** The commands for `git fast-import` that make a commit of these entries. */
const toCommit = (mark: number, branch: string, entries: Entries, parent?: number) => {
  const data = (text: string) => `data ${String(Buffer.byteLength(text))}\n${text}\n`
  const quote = (path: string) =>
    `"${[...Buffer.from(path)].map((byte) => `\\${byte.toString(8).padStart(3, "0")}`).join("")}"`
  return [
    `commit refs/heads/${branch}\nmark :${String(mark)}\ncommitter Someone <someone@example.com> 1 +0000\n`,
    data(branch),
    parent === undefined ? "" : `from :${String(parent)}\n`,
    "deleteall\n",
    ...[...entries].map(([path, entry]) => `M ${mode(entry)} inline ${quote(path)}\n${data(entry.content)}`),
    `get-mark :${String(mark)}\n`
  ].join("")
}

const displaySettings = `
[color]
  ui = always
[core]
  quotePath = true
[diff]
  mnemonicPrefix = true
  relative = true
  renames = copies
[status]
  relativePaths = true
  showUntrackedFiles = no
`

let created = 0

/** Creates the repository, and returns it with the entries of every state and the IDs of its commits. */
export const create = (generated: GeneratedRepository) => {
  const states = toStates(generated)
  created += 1
  const path = folder(`generated-${String(created)}`)
  git(path, "init", "--quiet", "--initial-branch=topic")
  const commits = [
    toCommit(1, "base", states.base),
    toCommit(2, "main", states.main, 1),
    toCommit(3, "topic", states.topic, 1),
    toCommit(4, "staged", states.staged, 3)
  ]
  const [base = "", main = "", topic = "", staged = ""] = gitWith(commits.join(""), path, "fast-import", "--quiet")
    .split("\n")
  git(path, "read-tree", staged)
  for (const [name, entry] of states.folder) {
    const file = join(path, name)
    mkdirSync(dirname(file), { recursive: true })
    if (entry.kind === "link") symlinkSync(entry.content, file)
    else {
      writeFileSync(file, entry.content)
      chmodSync(file, entry.executable ? 0o755 : 0o644)
    }
  }
  writeFileSync(join(path, ".git/info/exclude"), `${ignored}\n`)
  if (generated.displaySettings) appendFileSync(join(path, ".git/config"), displaySettings)
  return { ids: { base, main, staged, topic }, path, states }
}

const same = (one: Entry, other: Entry) => mode(one) === mode(other) && one.content === other.content

const compareCodePoints = (one: string, other: string) => {
  const [left, right] = [one, other].map((text) => Array.from(text, (character) => character.codePointAt(0) ?? 0))
  const at = left?.findIndex((point, index) => point !== right?.[index]) ?? -1
  return at === -1 ? one.length - other.length : (left?.[at] ?? 0) - (right?.[at] ?? -1)
}

const difference = (before: Entries, now: Entries): readonly Change[] =>
  [...new Set([...before.keys(), ...now.keys()])].sort(compareCodePoints).flatMap((path): readonly Change[] => {
    const [old, current] = [before.get(path), now.get(path)]
    if (old === undefined) return [{ path, change: "added" }]
    if (current === undefined) return [{ path, change: "deleted" }]
    if (old.kind !== current.kind) return [{ path, change: "type-changed" }]
    return same(old, current) ? [] : [{ path, change: "modified" }]
  })

/** The right answer for a repository, worked out from what was generated, without Git. */
export const expected = (
  { ids, states }: ReturnType<typeof create>,
  { from, mergeBase = false, to, uncommitted = false }: ChangesOptions
): Comparison => {
  const at = (name: "base" | "main" | "topic") =>
    ({ entries: states[name], state: { _tag: "Commit", id: ids[name] } }) as const
  const now = { entries: states.current, state: { _tag: "Uncommitted" } } as const
  const clean = difference(states.topic, states.current).length === 0
  const named = (name: string) => at(name === "main" ? "main" : "topic")
  const [before, later] = from === undefined
    ? clean && !uncommitted ? [at("base"), at("topic")] : [at("topic"), now]
    : [mergeBase ? at("base") : named(from), uncommitted ? now : named(to ?? "topic")]
  return { before: before.state, after: later.state, changes: difference(before.entries, later.entries) }
}

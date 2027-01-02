import { expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { UnreadableName } from "../../src/errors.js"
import type { Change } from "../../src/git/changes.js"
import {
  ask,
  compare,
  compareFolder,
  entry,
  id,
  lookUp,
  nestedHead,
  newFiles,
  nothing,
  repository
} from "./changes.setup.js"

const [main, other] = [id("a"), id("b")]

const commits = { ...repository, [lookUp("main")]: `${main}\n`, [lookUp("other")]: `${other}\n` }

/** The letters that Git writes, which it documents for `--raw`. */
const letters = { added: "A", deleted: "D", modified: "M", "type-changed": "T" } as const

// A name may hold anything but the character that ends it, such as a line break, a quote or a byte order mark.
const Name = Schema.Union([
  Schema.Literals([
    "a\nb",
    "\"quoted\"",
    "\ufeffmark",
    "\ufffd",
    "a\tb",
    ":100644",
    "\u{1f600}",
    "\uff5e",
    "in/a",
    "-x",
    // An accent of its own, which must not be joined with the letter.
    "e\u0301"
  ]),
  // Git's paths neither start nor end with a slash.
  Schema.String.check(Schema.isPattern(/^(?!\/)[^\0\ud800-\udfff]+(?<!\/)$/u))
])
const uniquePaths = Schema.makeFilter((places: readonly { readonly path: string }[]) =>
  new Set(places.map(({ path }) => path)).size === places.length
)
const Kind = Schema.Literals(["added", "deleted", "modified", "type-changed"])
// A file, a link and a nested repository.
const Mode = Schema.Literals(["100644", "120000", "160000"])

/** In the order in which Git lists paths, which is that of their bytes. */
const inOrder = <A extends { readonly path: string }>(found: readonly A[]) =>
  [...found].sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)))

it.effect.prop(
  "git.changes lists every path that differs between two commits, in order and with its kind of change",
  [Schema.Array(Schema.Struct({ path: Name, change: Kind, mode: Mode })).check(uniquePaths)],
  ([generated]) =>
    Effect.gen(function*() {
      const changes = inOrder(generated)
      const { changes: found } = yield* ask(
        {
          ...commits,
          [compare(main, other)]: changes.map(({ change, mode, path }) => entry(letters[change], path, mode)).join("")
        },
        { from: "main", to: "other" }
      )
      expect(found).toStrictEqual(changes.map(({ change, path }): Change => ({ change, path })))
    }),
  { fails: true }
)

/** What Git says of a path in the folder: how a tracked one differs, and what is there that Git does not track. */
const Place = Schema.Union([
  Schema.Struct({ path: Name, tracked: Kind, mode: Mode }),
  // With `tracked`, it was removed from the index alone.
  Schema.Struct({
    path: Name,
    tracked: Schema.optional(Schema.Literal("deleted")),
    untracked: Schema.Literals(["file", "repository", "repository without a commit"])
  })
])

/** The change to list for a path, if there is one. */
const expected = (place: typeof Place.Type): readonly Change[] => {
  // Git cannot store a repository without a commit, so it is as if nothing were there.
  const isThere = "untracked" in place && place.untracked !== "repository without a commit"
  const change = isThere ? place.tracked === undefined ? "added" : "modified" : place.tracked
  return change === undefined ? [] : [{ path: place.path, change }]
}

it.effect.prop(
  "git.changes lists every tracked path that differs in the folder and every new one, each once and in order",
  [Schema.Array(Place).check(uniquePaths)],
  ([generated]) =>
    Effect.gen(function*() {
      const places = inOrder(generated)
      const untracked = places.flatMap((place) => "untracked" in place ? [place] : [])
      const nested = untracked.filter(({ untracked }) => untracked !== "file")
      const { changes } = yield* ask(
        {
          ...commits,
          [compareFolder(main)]: places.map(({ path, tracked, ...place }) =>
            tracked === undefined ? "" : entry(letters[tracked], path, "mode" in place ? place.mode : undefined)
          ).join(""),
          // Git ends the name of a repository with a slash.
          [newFiles]: untracked.map(({ path, untracked }) => `${path}${untracked === "file" ? "" : "/"}\0`).join(""),
          ...Object.fromEntries(
            nested.map(({ path, untracked }) => [nestedHead(path), untracked === "repository" ? `${other}\n` : nothing])
          )
        },
        { from: "main", uncommitted: true }
      )
      expect(changes).toStrictEqual(places.flatMap(expected))
    }),
  { fails: true }
)

it.effect.fails("git.changes keeps a byte order mark in the first name, and orders names by bytes, not by UTF-16", () =>
  Effect.gen(function*() {
    const { changes } = yield* ask(
      { ...commits, [compareFolder(main)]: entry("M", "\u{1f600}"), [newFiles]: "\ufeffmark\0\uff5e\0" },
      { from: "main", uncommitted: true }
    )
    expect(changes.map(({ path }) => path)).toStrictEqual(["\ufeffmark", "\uff5e", "\u{1f600}"])
  }))

const Ascii = Schema.String.check(Schema.isPattern(/^[ -.0-~]*$/))

// One such byte between ASCII characters is how another encoding writes a letter such as é, and never valid UTF-8.
it.effect.prop(
  "git.changes fails with UnreadableName, when a path is not valid UTF-8",
  {
    after: Ascii,
    before: Ascii,
    source: Schema.Literals([compare(main, other), compareFolder(main), newFiles]),
    byte: Schema.Int.check(Schema.isBetween({ maximum: 0xff, minimum: 0x80 }))
  },
  ({ after, before, byte, source }) =>
    Effect.gen(function*() {
      const name = `${before}${String.fromCharCode(byte)}${after}`
      const listed = source === newFiles ? `a\0${name}\0` : `${entry("M", "a")}${entry("M", name)}`
      const { method, reason } = yield* Effect.flip(ask(
        { ...commits, [compareFolder(main)]: "", [source]: { stdout: Buffer.from(listed, "latin1") } },
        { from: "main", ...source === compare(main, other) ? { to: "other" } : { uncommitted: true } }
      ))
      expect(method).toBe("changes")
      expect(reason).toBeInstanceOf(UnreadableName)
      // How the byte is shown is left open.
      expect(reason).toMatchObject({ path: expect.stringContaining(before) as string })
    }),
  { fails: true }
)

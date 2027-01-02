import { expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { UnreadableName } from "../../src/errors.js"
import type { Change } from "../../src/git/changes.js"
import { ask, compare, entry, id, lookUp, places } from "./changes.setup.js"

const [main, other] = [id("a"), id("b")]

/** Lists what differs between two commits, where Git writes this. */
const list = (stdout: string | Uint8Array) =>
  ask(
    (folder) => ({
      ...places(folder),
      [lookUp("main")]: `${main}\n`,
      [lookUp("other")]: `${other}\n`,
      [compare(main, other)]: { stdout }
    }),
    { from: "main", to: "other" }
  )

/** The letters that Git writes, which it documents for `--raw`. */
const letters = { added: "A", deleted: "D", modified: "M", "type-changed": "T" } as const

// A name may hold anything but the character that ends it, such as a line break, a quote or a byte order mark.
const Name = Schema.Union([
  Schema.Literals(["a\nb", "\"quoted\"", "\ufeffmark", "\ufffd", "a\tb", ":100644", "\u{1f600}"]),
  Schema.String.check(Schema.isPattern(/^[^\0\ud800-\udfff]+$/u))
])
const Changes = Schema.Array(Schema.Struct({
  path: Name,
  change: Schema.Literals(["added", "deleted", "modified", "type-changed"]),
  // A file, a link and a nested repository.
  mode: Schema.Literals(["100644", "120000", "160000"])
}))

it.effect.prop(
  "git.changes lists every path that Git does, in the same order and with its kind of change",
  [Changes],
  ([
    changes
  ]) =>
    Effect.gen(function*() {
      const found = yield* list(changes.map(({ change, mode, path }) => entry(letters[change], path, mode)).join(""))
      expect(found.changes).toStrictEqual(changes.map(({ change, path }): Change => ({ change, path })))
    }),
  { fails: true }
)

const Ascii = Schema.String.check(Schema.isPattern(/^[ -~]*$/))

// One such byte between ASCII characters is how another encoding writes a letter such as é, and never valid UTF-8.
it.effect.prop(
  "git.changes fails with UnreadableName, when a path is not valid UTF-8",
  { after: Ascii, before: Ascii, byte: Schema.Int.check(Schema.isBetween({ maximum: 0xff, minimum: 0x80 })) },
  ({ after, before, byte }) =>
    Effect.gen(function*() {
      const name = `${before}${String.fromCharCode(byte)}${after}`
      const output = Buffer.from(`${entry("M", "a")}${entry("M", name)}`, "latin1")
      const { method, reason } = yield* Effect.flip(list(output))
      expect(method).toBe("changes")
      expect(reason).toBeInstanceOf(UnreadableName)
      // How the byte is shown is left open.
      expect(reason).toMatchObject({ path: expect.stringContaining(before) as string })
    }),
  { fails: true }
)

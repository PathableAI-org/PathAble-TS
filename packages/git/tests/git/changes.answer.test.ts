import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { readFileSync, readlinkSync } from "node:fs"
import { join } from "node:path"
import { changes, combinations, readAll } from "./changes.setup.js"
import { create, expected, GeneratedRepository, mode } from "./generated-repository.js"
import { git } from "./setup.js"

// Each answer takes about ten Git processes, so these run fewer inputs than the default.
const options = { arbitrary: { runs: 25 }, timeout: 120_000 }

// Not marked as an expected failure, because that mark would hide a mistake in the helper.
it.effect.prop(
  "the helper creates the repository that was generated",
  [GeneratedRepository],
  ([generated]) =>
    Effect.sync(() => {
      const { ids, path, states } = create(generated)
      /** What Git lists, as `<mode> ... <tab><path>`. */
      const listed = (...args: readonly string[]) =>
        git(path, ...args, "-z").split("\0").slice(0, -1).map((line) => {
          const [details = "", ...name] = line.split("\t")
          return `${details.slice(0, 6)} ${name.join("\t")}`
        }).sort()
      const entries = (state: keyof typeof states) =>
        [...states[state]].map(([name, entry]) => `${mode(entry)} ${name}`).sort()
      expect(listed("ls-tree", "-r", ids.base)).toStrictEqual(entries("base"))
      expect(listed("ls-tree", "-r", "main")).toStrictEqual(entries("main"))
      expect(listed("ls-tree", "-r", "HEAD")).toStrictEqual(entries("topic"))
      expect(listed("ls-files", "--stage")).toStrictEqual(entries("staged"))
      for (const [name, entry] of states.folder) {
        const file = join(path, name)
        expect(entry.kind === "link" ? readlinkSync(file) : readFileSync(file, "utf8")).toBe(entry.content)
      }
    }),
  options
)

describe("git.changes names what it compared and lists exactly the paths that differ, sorted by code point, with", () => {
  for (const { options: asked, title } of combinations) {
    it.effect.prop(title, [GeneratedRepository], ([generated]) =>
      Effect.gen(function*() {
        const repository = create(generated)
        expect(yield* changes(repository.path, asked)).toStrictEqual(expected(repository, asked))
      }), { ...options, fails: true })
  }
})

describe("git.changes changes no file in the folder or in .git, with", () => {
  for (const { options: asked, title } of combinations) {
    it.effect.prop(title, [GeneratedRepository], ([generated]) =>
      Effect.gen(function*() {
        const { path } = create(generated)
        const before = readAll(path)
        yield* changes(path, asked)
        expect(readAll(path)).toStrictEqual(before)
      }), { ...options, arbitrary: { runs: 5 }, fails: true })
  }
})

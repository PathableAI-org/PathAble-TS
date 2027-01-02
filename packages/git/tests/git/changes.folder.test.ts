import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { existsSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs"
import { dirname, join } from "node:path"
import {
  type Answers,
  changesWith,
  compare,
  entry,
  envOf,
  type Files,
  type Folder,
  folderAs,
  id,
  lookUp,
  nothing,
  places,
  runWithAnswers,
  withFolder
} from "./changes.setup.js"
import type { Call } from "./test-run.js"

const [head, tree] = [id("a"), id("1")]
const add = "-C . add --all --sparse --pathspec-from-file=- --pathspec-file-nul"
const keepPresent = "-C . update-index -z --no-skip-worktree --stdin"
/** An index is not text. */
const content = Buffer.from([0x44, 0x49, 0xff, 0x00])
const time = new Date("2026-01-01T00:00:00Z")

/** Calls `changes` for the uncommitted changes, and returns every command that Git was given. */
const record = (folder: Folder, answers: Answers = {}) => {
  const git = runWithAnswers(folder, {
    ...places(folder),
    ...folderAs(folder, tree),
    [lookUp("HEAD")]: `${head}\n`,
    [compare(head, tree)]: entry("A", "a"),
    ...answers
  })
  return changesWith(git.run, { uncommitted: true }).pipe(Effect.as(git.calls))
}

/** Calls `changes` in a folder with these files, and returns the paths that one command reads from standard input. */
const inputOf = (command: string, files: Files, answers: Answers) =>
  withFolder(files, (folder) =>
    Effect.gen(function*() {
      let input: readonly string[] | undefined
      const keep = ({ options: { stdin = "" } }: Call) => {
        // Git takes the last path with a NUL after it and without one.
        input = Buffer.from(stdin).toString().replace(/\0$/, "").split("\0")
        return ""
      }
      yield* record(folder, { ...answers, [command]: keep })
      return input
    }))

describe("git.changes stages everything in a copy of the index", () => {
  it.effect.fails("with the content and the times of the real one, by which Git finds an edit", () =>
    withFolder({ "store/index": content }, (folder) =>
      Effect.gen(function*() {
        const index = join(folder.store, "index")
        utimesSync(index, time, time)
        const found: unknown[] = []
        yield* record(folder, {
          "-C . ls-files -z -t": (call) => {
            const copy = envOf(call).index
            found.push({ content: readFileSync(copy), isCopy: copy !== index, time: statSync(copy).mtime })
            return ""
          }
        })
        expect(found).toStrictEqual([{ content, isCopy: true, time }])
      })))

  it.effect.fails("which does not exist before the first file is staged", () =>
    withFolder({}, (folder) =>
      Effect.gen(function*() {
        const found: boolean[] = []
        yield* record(folder, {
          [lookUp("HEAD")]: nothing,
          "hash-object -t tree --stdin": `${id("3")}\n`,
          [compare(id("3"), tree)]: "",
          [add]: (call) => {
            found.push(existsSync(envOf(call).index))
            return ""
          }
        })
        expect(found).toStrictEqual([false])
      })))

  it.effect.fails("and leaves the folder as it was", () =>
    withFolder({ "store/index": "the index", a: "1" }, (folder) =>
      Effect.gen(function*() {
        const before = readdirSync(dirname(folder.root), { recursive: true })
        yield* record(folder)
        expect(readdirSync(dirname(folder.root), { recursive: true })).toStrictEqual(before)
      })))

  it.effect.fails("and compares the folder where its new objects are", () =>
    withFolder({}, (folder) =>
      Effect.gen(function*() {
        const objects: string[] = []
        const indexes: string[] = []
        const keep = (call: Call) => {
          const used = envOf(call)
          expect(existsSync(used.objects)).toBe(true)
          objects.push(used.objects)
          indexes.push(used.index)
          return ""
        }
        yield* record(folder, { [add]: keep, [compare(head, tree)]: keep })
        expect(objects).toHaveLength(2)
        expect(objects[0]).toBe(objects[1])
        expect([...objects, ...indexes].filter((path) => existsSync(path))).toStrictEqual([])
      })))

  it.effect.fails("and leaves no temporary file when Git fails", () =>
    withFolder({ "store/index": "the index" }, (folder) =>
      Effect.gen(function*() {
        const used: string[] = []
        yield* Effect.flip(record(folder, {
          [add]: (call) => {
            used.push(envOf(call).index, envOf(call).objects)
            return { exitCode: 128, stderr: "failed" }
          }
        }))
        expect(used.map((path) => existsSync(path))).toStrictEqual([false, false])
      })))
})

/** Part of a name, with characters that Git, a pattern or a list of lines could read as something else. */
const Name = Schema.Literals(["", "a", " b", "line\nbreak", "*", ":(top)", "\u00e9", "-x", "\"q\""])

describe("git.changes stages", () => {
  it.effect.fails("everything in the repository", () =>
    Effect.gen(function*() {
      expect(yield* inputOf(add, {}, {})).toStrictEqual([":/"])
    }))

  it.effect.fails("after Git is told not to skip a path, and before it writes the tree", () =>
    withFolder({ present: "1" }, (folder) =>
      Effect.gen(function*() {
        const calls = yield* record(folder, { "-C . ls-files -z -t": "S present\0", [keepPresent]: "" })
        const steps = ["update-index", "add", "write-tree"]
        const order = calls.flatMap(({ args }) => steps.filter((step) => args.includes(step)))
        expect(order).toStrictEqual(steps)
      })))

  it.effect.prop(
    "a path that Git was told to skip, when it is in the folder after all",
    [Schema.Array(Schema.Struct({ isHere: Schema.Boolean, isSkipped: Schema.Boolean, name: Name }))],
    ([entries]) =>
      Effect.gen(function*() {
        const paths = entries.map(({ name, ...entry }, index) => ({ ...entry, path: `${String(index)}${name}` }))
        const here = paths.filter(({ isHere }) => isHere).map(({ path }) => [path, "1"])
        const input = yield* inputOf(keepPresent, Object.fromEntries(here) as Files, {
          "-C . ls-files -z -t": paths.map(({ isSkipped, path }) => `${isSkipped ? "S" : "H"} ${path}\0`).join("")
        })
        const expected = paths.filter(({ isHere, isSkipped }) => isHere && isSkipped).map(({ path }) => path)
        // Without such a path, there is nothing to tell Git.
        expect(input ?? []).toStrictEqual(expected)
      }),
    { fails: true }
  )

  // Git names a nested repository alone, or its files one by one when the outer repository tracks a file there. It
  // refuses one without a commit.
  it.effect.prop(
    "every new path, but nothing of a nested repository without a commit",
    [Schema.Array(Schema.Struct({
      file: Schema.optional(Name),
      // As in a linked worktree, where `.git` is a file.
      isLinked: Schema.Boolean,
      kind: Schema.Literals(["folder", "repository", "repository without a commit"]),
      name: Name,
      parents: Schema.Literals(["", "deep/", "very/deep/"])
    }))],
    ([places]) =>
      Effect.gen(function*() {
        const found = places.map(({ file, isLinked, kind, name, parents }, index) => {
          const folder = `${parents}${String(index)}${name}`
          const inFolder = `${folder}/sub/f${file ?? ""}`
          return {
            folder,
            git: isLinked ? ".git" : ".git/HEAD",
            kind,
            path: file === undefined && kind !== "folder" ? `${folder}/` : inFolder
          }
        })
        const repositories = found.filter(({ kind }) => kind !== "folder")
        const input = yield* inputOf(
          add,
          Object.fromEntries(repositories.map(({ folder, git }) => [`${folder}/${git}`, ""])),
          {
            "-C . ls-files -z --others --exclude-standard": found.map(({ path }) => `${path}\0`).join(""),
            ...Object.fromEntries(repositories.map(({ folder, kind }) => [
              `-C ${folder} rev-parse --verify --quiet HEAD`,
              kind === "repository" ? `${id("b")}\n` : nothing
            ]))
          }
        )
        const refused = found.filter(({ kind }) => kind === "repository without a commit")
        const left = refused.map(({ path }) => `:(top,exclude,literal)${path.replace(/\/$/, "")}`)
        expect(input?.[0]).toBe(":/")
        expect(new Set(input?.slice(1))).toStrictEqual(new Set(left))
      }),
    { fails: true }
  )
})

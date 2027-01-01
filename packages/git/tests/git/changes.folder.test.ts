import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { existsSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs"
import { join } from "node:path"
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
    withFolder({ ".git/index": content }, (folder) =>
      Effect.gen(function*() {
        const index = join(folder.root, ".git/index")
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
    withFolder({ ".git/index": "the index", a: "1" }, (folder) =>
      Effect.gen(function*() {
        const before = readdirSync(folder.root, { recursive: true })
        yield* record(folder)
        expect(readdirSync(folder.root, { recursive: true })).toStrictEqual(before)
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
    withFolder({ ".git/index": "the index" }, (folder) =>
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

describe("git.changes stages", () => {
  it.effect.fails("everything in the repository", () =>
    Effect.gen(function*() {
      expect(yield* inputOf(add, {}, {})).toStrictEqual([":/"])
    }))

  it.effect.fails("a path that Git was told to skip, when it is in the folder after all", () =>
    Effect.gen(function*() {
      const input = yield* inputOf(
        keepPresent,
        { a: "1", "line\nbreak": "1", present: "1" },
        { "-C . ls-files -z -t": "H a\0S absent\0S present\0S line\nbreak\0" }
      )
      expect(input).toStrictEqual(["present", "line\nbreak"])
    }))

  it.effect.fails("a nested repository with a commit, and nothing of one without, which Git refuses", () =>
    Effect.gen(function*() {
      const files = { ".git/HEAD": "", "new/.git/HEAD": "", "with/.git/HEAD": "" }
      const input = yield* inputOf(add, files, {
        "-C . ls-files -z --others --exclude-standard": "c\0new/\0with/\0",
        "-C new rev-parse --verify --quiet HEAD": nothing,
        "-C with rev-parse --verify --quiet HEAD": `${id("b")}\n`
      })
      expect(input).toStrictEqual([":/", ":(top,exclude,literal)new"])
    }))

  // Git lists the files of a nested repository one by one when the outer one tracks a file there.
  it.effect.fails("a new file beside a tracked one, unless it is in a nested repository without a commit", () =>
    Effect.gen(function*() {
      const files = { ".git/HEAD": "", "deep/new/.git/HEAD": "", "new/.git/HEAD": "", "with/.git/HEAD": "" }
      const input = yield* inputOf(add, files, {
        "-C . ls-files -z --others --exclude-standard": "deep/new/a\0e/f\0new/sub/folder/b*\0with/c\0",
        "-C deep/new rev-parse --verify --quiet HEAD": nothing,
        "-C new rev-parse --verify --quiet HEAD": nothing,
        "-C with rev-parse --verify --quiet HEAD": `${id("b")}\n`
      })
      expect(input).toStrictEqual([
        ":/",
        ":(top,exclude,literal)deep/new/a",
        ":(top,exclude,literal)new/sub/folder/b*"
      ])
    }))
})

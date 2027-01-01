import { beforeAll, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { chmodSync, mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { CommitNotFound, IncompleteHistory, MissingContents, UnreadableName } from "../../src/errors.js"
import type { ChangesOptions } from "../../src/git/changes.js"
import { changes, readAll } from "./changes.setup.js"
import { folder, git } from "./setup.js"

type Contents = Readonly<Record<string, string>>

const write = (path: string, contents: Contents) => {
  for (const [name, content] of Object.entries(contents)) {
    const file = join(path, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
}

/** Writes files, and commits everything in the folder. */
const commit = (path: string, contents: Contents) => {
  write(path, contents)
  git(path, "add", "--all")
  git(path, "commit", "--quiet", "--message", "A commit")
}

const createEmpty = (path: string) => {
  mkdirSync(path, { recursive: true })
  git(path, "init", "--quiet", "--initial-branch=main")
}

/** Creates the repository of one case, in a commit. */
const createWith = (path: string, contents: Contents) => {
  createEmpty(path)
  commit(path, contents)
}

/** Creates a folder with a repository of its own inside the repository. */
const createNested = (path: string, contents: Contents) => {
  createWith(join(path, "nested"), contents)
}

interface Case {
  readonly title: string
  readonly prepare: (path: string) => void
  /** The folder to ask about, inside the prepared one. By default, that one itself. */
  readonly inside?: string
  /** By default, everything uncommitted. */
  readonly options?: ChangesOptions
}

/**
 * Prepares the repositories of some cases before their tests, and returns the function that finds each. A mistake there
 * fails the run. Inside a test, it would look like the expected failure.
 */
const prepareAll = (group: string, cases: readonly Case[]) => {
  const paths = new Map<string, string>()
  beforeAll(() => {
    const parent = folder(group)
    for (const [index, { inside = "", prepare, title }] of cases.entries()) {
      const path = join(parent, String(index))
      mkdirSync(path)
      prepare(path)
      paths.set(title, join(path, inside))
    }
  })
  const pathOf = ({ title }: Case) => paths.get(title) ?? ""
  return {
    ask: (each: Case) => changes(pathOf(each), each.options ?? { uncommitted: true }),
    pathOf
  }
}

/** The path of a file whose name is not valid UTF-8. */
const unreadable = (path: string) => Buffer.concat([Buffer.from(`${path}/caf`), Buffer.from([0xe9])])

/** Makes a branch without a commit the current one, which also empties the folder. */
const switchToEmptyBranch = (path: string) => {
  git(path, "switch", "--quiet", "--orphan", "fresh")
}

/** Creates a repository with two commits, and a clone with only the last one of each branch. */
const cloneNewest = (path: string) => {
  const origin = join(path, "origin")
  createWith(origin, { a: "1" })
  commit(origin, { a: "2" })
  git(path, "clone", "--quiet", "--depth=1", `file://${origin}`, "clone")
}

/** Creates a repository with two commits, and a clone without what the filter leaves out. */
const clonePartly = (path: string, filter: string) => {
  const origin = join(path, "origin")
  createWith(origin, { "sub/a": "1" })
  commit(origin, { "sub/a": "2" })
  git(origin, "config", "uploadpack.allowFilter", "true")
  git(path, "clone", "--quiet", `--filter=${filter}`, `file://${origin}`, "clone")
}

describe("git.changes lists exactly what differs", () => {
  const cases: readonly (Case & { readonly listed: readonly string[] })[] = [
    // Nested repositories

    {
      title: "when a nested repository is at another commit",
      prepare: (path) => {
        createNested(path, { a: "1" })
        createWith(path, { b: "1" })
        commit(join(path, "nested"), { a: "2" })
      },
      listed: ["modified nested"]
    },
    {
      title: "when a nested repository is at another commit, and a setting hides that",
      prepare: (path) => {
        createNested(path, { a: "1" })
        createWith(path, { ".gitmodules": "[submodule \"nested\"]\n  path = nested\n  url = ./nested\n" })
        git(path, "config", "submodule.nested.ignore", "all")
        commit(join(path, "nested"), { a: "2" })
      },
      listed: ["modified nested"]
    },
    {
      title: "when a nested repository has only uncommitted changes",
      prepare: (path) => {
        createNested(path, { a: "1" })
        createWith(path, { b: "1" })
        write(join(path, "nested"), { a: "2", c: "1" })
      },
      listed: []
    },
    {
      title: "in the current commit, when only a nested repository has uncommitted changes",
      options: {},
      prepare: (path) => {
        createNested(path, { a: "1" })
        createWith(path, { b: "1" })
        commit(path, { b: "2" })
        write(join(path, "nested"), { a: "2" })
      },
      listed: ["modified b"]
    },
    {
      title: "when a nested repository is new",
      prepare: (path) => {
        createWith(path, { b: "1" })
        createNested(path, { a: "1" })
      },
      listed: ["added nested"]
    },
    {
      title: "when the folder of a nested repository is empty",
      prepare: (path) => {
        createNested(path, { a: "1" })
        createWith(path, { b: "1" })
        rmSync(join(path, "nested"), { recursive: true })
        mkdirSync(join(path, "nested"))
      },
      listed: []
    },
    {
      title: "when the folder of a nested repository is gone",
      prepare: (path) => {
        createNested(path, { a: "1" })
        createWith(path, { b: "1" })
        rmSync(join(path, "nested"), { recursive: true })
      },
      listed: ["deleted nested"]
    },
    {
      title: "when a file became a nested repository",
      prepare: (path) => {
        createWith(path, { nested: "1" })
        rmSync(join(path, "nested"))
        createNested(path, { a: "1" })
      },
      listed: ["type-changed nested"]
    },
    {
      title: "when the folder holds another repository without a commit",
      prepare: (path) => {
        createWith(path, { b: "1" })
        createEmpty(join(path, "nested"))
        write(path, { c: "1", "nested/a": "1" })
      },
      listed: ["added c"]
    },
    {
      title: "when a repository without a commit surrounds a file that the outer one tracks",
      prepare: (path) => {
        createWith(path, { "nested/a": "1" })
        createEmpty(join(path, "nested"))
        write(path, { "nested/a": "2", "nested/new": "1" })
      },
      listed: ["modified nested/a"]
    },

    // Paths that Git was told to leave alone

    {
      title: "when a path is left out of the folder, whether or not something is there",
      prepare: (path) => {
        createWith(path, { absent: "1", present: "1" })
        git(path, "update-index", "--skip-worktree", "absent", "present")
        rmSync(join(path, "absent"))
        write(path, { present: "2" })
      },
      listed: ["modified present"]
    },
    {
      title: "when a file is assumed to be unchanged",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "update-index", "--assume-unchanged", "a")
        write(path, { a: "2" })
      },
      listed: []
    },
    {
      title: "in a partial checkout",
      prepare: (path) => {
        createWith(path, { "in/a": "1", "out/absent": "1", "out/present": "1" })
        git(path, "sparse-checkout", "set", "in")
        write(path, { "out/new": "1", "out/present": "2" })
      },
      listed: ["added out/new", "modified out/present"]
    },

    // Settings that say what a file is

    {
      title: "when only the line endings that Git converts differ",
      prepare: (path) => {
        createWith(path, { a: "1\n" })
        git(path, "config", "core.autocrlf", "input")
        write(path, { a: "1\r\n" })
      },
      listed: []
    },
    {
      title: "when Git ignores the permission to run",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "config", "core.fileMode", "false")
        chmodSync(join(path, "a"), 0o755)
      },
      listed: []
    },
    {
      title: "when Git ignores the permission to run, and it is staged",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "config", "core.fileMode", "false")
        git(path, "update-index", "--chmod=+x", "a")
      },
      listed: ["modified a"]
    },
    {
      title: "when a filter stores the same content",
      prepare: (path) => {
        createEmpty(path)
        git(path, "config", "filter.upper.clean", "tr a-z A-Z")
        commit(path, { ".gitattributes": "a filter=upper\n", a: "X" })
        write(path, { a: "x" })
      },
      listed: []
    },
    {
      title: "when a new file is ignored in the repository or by the person",
      prepare: (path) => {
        createWith(path, { ".gitignore": "ignored\n" })
        write(path, { "../ignore-list": "personal\n" })
        git(path, "config", "core.excludesFile", join(path, "../ignore-list"))
        write(path, { ignored: "1", new: "1", personal: "1" })
      },
      listed: ["added new"]
    },

    // The folder

    {
      title: "in the current commit, when a staged change was undone in the folder",
      options: {},
      prepare: (path) => {
        createWith(path, { a: "1" })
        commit(path, { a: "2" })
        write(path, { a: "3" })
        git(path, "add", "--all")
        write(path, { a: "2" })
      },
      listed: ["modified a"]
    },
    {
      title: "when an unchanged path is not valid UTF-8",
      prepare: (path) => {
        createEmpty(path)
        writeFileSync(unreadable(path), "1")
        commit(path, { a: "1" })
        write(path, { a: "2" })
      },
      listed: ["modified a"]
    },
    {
      title: "when an edit keeps the size and the times of the file",
      prepare: (path) => {
        const time = new Date("2026-01-01T00:00:00Z")
        createWith(path, { a: "1" })
        // The one time that Git compares and nothing can set.
        git(path, "config", "core.trustctime", "false")
        utimesSync(join(path, "a"), time, time)
        git(path, "update-index", "--refresh")
        write(path, { a: "2" })
        utimesSync(join(path, "a"), time, time)
        // Git reads the file itself only while its index is no newer than the file.
        utimesSync(join(path, ".git/index"), time, time)
      },
      listed: ["modified a"]
    },
    {
      title: "when a merge is unfinished",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "switch", "--quiet", "--create", "other")
        commit(path, { a: "2" })
        git(path, "switch", "--quiet", "main")
        commit(path, { a: "3" })
        expect(() => git(path, "merge", "other")).toThrow("Command failed")
      },
      listed: ["modified a"]
    },
    {
      title: "when Git keeps its index in two files",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "update-index", "--split-index")
        write(path, { b: "1" })
      },
      listed: ["added b"]
    },
    {
      title: "when another Git command holds the lock of the index",
      prepare: (path) => {
        createWith(path, { a: "1" })
        write(path, { ".git/index.lock": "", b: "1" })
      },
      listed: ["added b"]
    },
    {
      title: "in the whole repository, when asked in a folder of it",
      prepare: (path) => {
        createWith(path, { "sub/a": "1" })
        git(path, "config", "diff.relative", "true")
        write(path, { b: "1", "sub/a": "2" })
      },
      inside: "sub",
      listed: ["added b", "modified sub/a"]
    },
    {
      title: "in a second working folder of the repository",
      prepare: (path) => {
        const main = join(path, "main")
        createWith(main, { a: "1" })
        git(main, "worktree", "add", "--quiet", "../second")
        write(path, { "main/b": "1", "second/c": "1" })
      },
      inside: "second",
      listed: ["added c"]
    },

    // History

    {
      title: "when nothing is committed yet",
      options: {},
      prepare: (path) => {
        createEmpty(path)
        write(path, { a: "1" })
      },
      listed: ["added a"]
    },
    {
      title: "when nothing is committed yet, asked for the uncommitted changes",
      prepare: (path) => {
        createEmpty(path)
        write(path, { a: "1" })
      },
      listed: ["added a"]
    },
    {
      title: "from a commit to the uncommitted changes, when the current branch has no commit",
      options: { from: "main", uncommitted: true },
      prepare: (path) => {
        createWith(path, { a: "1" })
        switchToEmptyBranch(path)
        write(path, { b: "1" })
      },
      listed: ["deleted a", "added b"]
    },
    {
      title: "when a clone lacks the parent of the current commit, which the uncommitted changes do not need",
      options: {},
      prepare: (path) => {
        cloneNewest(path)
        write(path, { "clone/a": "3" })
      },
      inside: "clone",
      listed: ["modified a"]
    },
    {
      title: "in the first commit",
      options: {},
      prepare: (path) => {
        createWith(path, { a: "1" })
      },
      listed: ["added a"]
    },
    {
      title: "in the first commit, when the repository names its commits with SHA-256",
      options: {},
      prepare: (path) => {
        git(path, "init", "--quiet", "--object-format=sha256")
        commit(path, { a: "1" })
      },
      listed: ["added a"]
    },
    {
      title: "in a merge, which is what it brought in",
      options: {},
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "switch", "--quiet", "--create", "other")
        commit(path, { b: "1" })
        git(path, "switch", "--quiet", "main")
        commit(path, { c: "1" })
        git(path, "merge", "--quiet", "--no-edit", "other")
      },
      listed: ["added b"]
    },
    {
      title: "in a partial clone that lacks only the contents of files",
      options: {},
      prepare: (path) => {
        clonePartly(path, "blob:none")
      },
      inside: "clone",
      listed: ["modified sub/a"]
    }
  ]
  const { ask } = prepareAll("lists", cases)

  it.effect.each(cases)("$title", (each) =>
    Effect.gen(function*() {
      const { changes: found } = yield* ask(each)
      expect(found.map(({ change, path }) => `${change} ${path}`)).toStrictEqual(each.listed)
    }), { fails: true })
})

describe("git.changes names what it compared", () => {
  /** The expected sides, where anything but `Empty` and `Uncommitted` is a name of the commit. */
  const cases: readonly (Case & { readonly sides: readonly [string, string] })[] = [
    {
      title: "when nothing is committed yet",
      options: {},
      prepare: createEmpty,
      sides: ["Empty", "Uncommitted"]
    },
    {
      title: "when nothing is committed yet, asked for the uncommitted changes",
      prepare: createEmpty,
      sides: ["Empty", "Uncommitted"]
    },
    {
      title: "in the first commit",
      options: {},
      prepare: (path) => {
        createWith(path, { a: "1" })
      },
      sides: ["Empty", "HEAD"]
    },
    {
      title: "in the first commit of a branch, when the clone lacks commits of another",
      options: {},
      prepare: (path) => {
        cloneNewest(path)
        switchToEmptyBranch(join(path, "clone"))
        commit(join(path, "clone"), { b: "1" })
      },
      inside: "clone",
      sides: ["Empty", "HEAD"]
    },
    {
      title: "from a tag with a message, which leads to a commit",
      options: { from: "v1" },
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "tag", "--annotate", "--message", "A tag", "v1")
        commit(path, { a: "2" })
      },
      sides: ["HEAD~1", "HEAD"]
    }
  ]
  const { ask, pathOf } = prepareAll("sides", cases)

  it.effect.each(cases)("$title", (each) =>
    Effect.gen(function*() {
      const { after, before } = yield* ask(each)
      const [first, second] = each.sides.map((side) =>
        side === "Empty" || side === "Uncommitted"
          ? { _tag: side }
          : { _tag: "Commit", id: git(pathOf(each), "rev-parse", side).trim() }
      )
      expect([before, after]).toStrictEqual([first, second])
    }), { fails: true })
})

describe("git.changes changes no file in the folder or in .git", () => {
  const cases: readonly Case[] = [
    {
      title: "when Git keeps its index in two files",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "update-index", "--split-index")
        write(path, { b: "1" })
      }
    },
    {
      title: "when a setting lets Git keep every index in two files",
      prepare: (path) => {
        createWith(path, { a: "1" })
        git(path, "config", "core.splitIndex", "true")
        write(path, { b: "1" })
      }
    },
    {
      title: "when it fails",
      prepare: (path) => {
        createWith(path, { a: "1" })
        writeFileSync(unreadable(path), "1")
      }
    },
    {
      title: "when a partial clone lacks a folder",
      options: { from: "HEAD~1", uncommitted: true },
      prepare: (path) => {
        clonePartly(path, "tree:0")
      },
      inside: "clone"
    }
  ]
  const { ask, pathOf } = prepareAll("untouched", cases)

  it.effect.each(cases)("$title", (each) =>
    Effect.gen(function*() {
      const before = readAll(pathOf(each))
      yield* Effect.result(ask(each))
      expect(readAll(pathOf(each))).toStrictEqual(before)
    }), { fails: true })
})

describe("git.changes fails", () => {
  const cases: readonly (Case & { readonly reason: object })[] = [
    ...[
      "missing",
      "-x",
      "--all",
      "^HEAD",
      "HEAD..HEAD",
      "HEAD^{tree}",
      ":a",
      "HEAD HEAD",
      "HEAD\nHEAD",
      "",
      // Git ends with another exit code for the next ones.
      "main@{5}",
      "@{upstream}",
      // A whole ID, which Git takes as a name without looking for the commit.
      "1".repeat(40)
    ].map((name) => ({
      title: `with CommitNotFound for ${JSON.stringify(name)}`,
      options: { from: name },
      prepare: (path: string) => {
        createWith(path, { a: "1" })
      },
      reason: new CommitNotFound({ name })
    })),
    {
      title: "with CommitNotFound for a second name",
      options: { from: "HEAD", to: "missing" },
      prepare: (path) => {
        createWith(path, { a: "1" })
      },
      reason: new CommitNotFound({ name: "missing" })
    },
    {
      title: "with CommitNotFound for HEAD, when a commit is to be compared and nothing is committed yet",
      options: { from: "HEAD" },
      prepare: createEmpty,
      reason: new CommitNotFound({ name: "HEAD" })
    },
    {
      title: "with CommitNotFound for HEAD, when the other commit exists and the current branch has none",
      options: { from: "main" },
      prepare: (path) => {
        createWith(path, { a: "1" })
        switchToEmptyBranch(path)
      },
      reason: new CommitNotFound({ name: "HEAD" })
    },
    {
      title: "with CommitNotFound for HEAD, when only the branch point needs it",
      options: { from: "main", mergeBase: true, uncommitted: true },
      prepare: (path) => {
        createWith(path, { a: "1" })
        switchToEmptyBranch(path)
      },
      reason: new CommitNotFound({ name: "HEAD" })
    },
    {
      title: "with IncompleteHistory, when a clone lacks the parent of the current commit",
      options: {},
      prepare: cloneNewest,
      inside: "clone",
      reason: new IncompleteHistory()
    },
    ...[
      { filter: "tree:0", lacking: "every folder", options: {} },
      { filter: "tree:1", lacking: "a folder in another", options: {} },
      {
        filter: "tree:0",
        lacking: "the folders to compare the files with",
        options: { from: "HEAD~1", uncommitted: true }
      }
    ].map(({ filter, lacking, options }) => ({
      title: `with MissingContents and without a download, when a partial clone lacks ${lacking}`,
      options,
      prepare: (path: string) => {
        clonePartly(path, filter)
      },
      inside: "clone",
      reason: new MissingContents()
    }))
  ]
  const { ask } = prepareAll("failures", cases)

  it.effect.each(cases)("$title", (each) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(ask(each))
      expect(error).toMatchObject({ method: "changes", reason: each.reason })
    }), { fails: true })
})

describe("git.changes fails with UnreadableName, when a path that is not valid UTF-8", () => {
  const createUnreadable = (path: string) => {
    createEmpty(path)
    writeFileSync(unreadable(path), "1")
    commit(path, { a: "1" })
  }
  const cases: readonly Case[] = [
    {
      title: "is added",
      prepare: (path) => {
        createWith(path, { a: "1" })
        writeFileSync(unreadable(path), "1")
      }
    },
    {
      title: "is modified",
      prepare: (path) => {
        createUnreadable(path)
        writeFileSync(unreadable(path), "2")
      }
    },
    {
      title: "is deleted",
      prepare: (path) => {
        createUnreadable(path)
        rmSync(unreadable(path))
      }
    }
  ]
  const { ask } = prepareAll("unreadable", cases)

  it.effect.each(cases)("$title", (each) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(ask(each))
      expect(reason).toBeInstanceOf(UnreadableName)
      // How the byte is shown is left open.
      expect(reason).toMatchObject({ path: expect.stringMatching(/caf./) as string })
    }), { fails: true })
})

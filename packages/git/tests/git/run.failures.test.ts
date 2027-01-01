import { beforeAll, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { GitError, type GitFailed, RepositoryNotFound } from "../../src/index.js"
import { createRepository, folder, here, inherited, outside, run, runWith, script } from "./setup.js"

const missing = join(outside, "missing")
/** A file where a folder is expected. */
const file = join(outside, "file")
/** A working folder whose repository is gone, as after its main checkout was deleted. */
const orphan = folder("orphan")
/** A repository with a submodule whose own repository is gone. */
const parent = folder("parent")

beforeAll(() => {
  writeFileSync(file, "")
  writeFileSync(join(orphan, ".git"), `gitdir: ${join(missing, ".git/worktrees/orphan")}\n`)
  const submodule = join(parent, "submodule")
  mkdirSync(submodule)
  createRepository(submodule)
  createRepository(parent)
  rmSync(join(submodule, ".git"), { recursive: true })
  writeFileSync(join(submodule, ".git"), `gitdir: ${join(missing, ".git/modules/submodule")}\n`)
})

describe("git.run fails with RepositoryNotFound", () => {
  it.effect.each([
    { args: ["status"], folder: missing, state: "that does not exist" },
    { args: ["status"], folder: file, state: "that is a file" },
    { args: ["status"], folder: join(file, "folder"), state: "whose path goes through a file" },
    { args: ["status"], folder: outside, state: "from which Git finds no repository" },
    { args: ["status"], folder: orphan, state: "whose repository is gone" },
    // Git reports this one with another exit code and in other words.
    { args: ["diff"], folder: outside, state: "from which git diff finds no repository" }
  ])("for a folder $state", ({ args, folder: named }) =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(runWith({ folder: named }, args))
      expect(error).toStrictEqual(new GitError({ method: "run", reason: new RepositoryNotFound({ folder: named }) }))
    }))

  it.effect("and gives the current folder when none is named", () =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(runWith(undefined, ["status"]))
      expect(reason).toMatchObject({ _tag: "RepositoryNotFound", folder: outside })
    }))

  it.effect("but not when the caller accepts the exit code", () =>
    Effect.gen(function*() {
      const { exitCode } = yield* runWith({ folder: outside }, ["status"], { exitCodes: [128] })
      expect(exitCode).toBe(128)
    }))

  it.effect("but not for a command that needs no repository", () =>
    Effect.gen(function*() {
      const { exitCode } = yield* runWith({ folder: outside }, ["--version"])
      expect(exitCode).toBe(0)
    }))
})

describe("git.run fails with GitNotStarted", () => {
  const notExecutable = join(outside, "not-executable")

  it.effect.each([
    { program: "no-such-git", state: "is not on the search path" },
    { program: notExecutable, state: "cannot be executed" }
  ])("when the program $state", ({ program }) =>
    Effect.gen(function*() {
      writeFileSync(notExecutable, "", { mode: 0o600 })
      const error = yield* Effect.flip(runWith({ command: [program, "argument"], folder: here }, ["status"]))
      expect(error).toMatchObject({
        _tag: "GitError",
        method: "run",
        reason: { _tag: "GitNotStarted", cause: expect.anything() as unknown, program }
      })
    }))

  it.effect.each([
    { argument: "a".repeat(2 * 1024 * 1024), state: "is too long to start a program" },
    { argument: "a\0b", state: "holds a NUL character" }
  ])("when an argument $state", ({ argument }) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(run(["log", "--grep", argument]))
      expect(reason).toMatchObject({ _tag: "GitNotStarted", cause: expect.anything() as unknown, program: "git" })
    }))

  it.effect("when git is not installed", () =>
    Effect.gen(function*() {
      const { reason } = yield* inherited({ env: { PATH: folder("empty") } }, Effect.flip(run(["status"])))
      expect(reason).toMatchObject({ _tag: "GitNotStarted", program: "git" })
    }))
})

describe("git.run fails with GitFailed", () => {
  it.effect("when Git gives another reason with the exit code of a missing repository", () =>
    Effect.gen(function*() {
      const args = ["rev-parse", "--verify", "no-such-branch"]
      const error = yield* Effect.flip(run(args))
      const stderr = "fatal: Needed a single revision\n"
      const reason = { _tag: "GitFailed", args, exitCode: 128, stderr } satisfies Partial<GitFailed>
      expect(error).toMatchObject({ _tag: "GitError", method: "run", reason })
    }))

  it.effect.each([
    { args: ["config", "example.key"], exitCode: 1, state: "a setting is not set, in a folder without a repository" },
    { args: ["ls-remote", missing], exitCode: 128, state: "a remote is missing, in a folder without a repository" },
    { args: ["ls-remote", missing], exitCode: 128, folder: here, state: "a remote is missing, in a repository" }
  ])("when $state", ({ args, exitCode, folder: named = outside }) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(runWith({ folder: named }, args))
      expect(reason).toMatchObject({ _tag: "GitFailed", args, exitCode })
    }))

  it.effect.each([
    { args: ["status"], folder: parent, state: "submodule" },
    { args: ["ls-remote", orphan], folder: here, state: "remote" }
  ])("when Git finds the repository, and not that of a $state", ({ args, folder: named }) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(runWith({ folder: named }, args))
      expect(reason).toMatchObject({
        _tag: "GitFailed",
        args,
        exitCode: 128,
        // The second is from recent versions of Git.
        stderr: expect.stringMatching(/not a git repository|does not point to a valid repository/) as unknown
      })
    }))

  it.effect("without an exit code when something else ends Git", () =>
    Effect.gen(function*() {
      // The parent of the script is Git itself.
      const args = script("echo message >&2; kill -9 $PPID")
      const { reason } = yield* Effect.flip(run(args))
      expect(reason).toMatchObject({ _tag: "GitFailed", args, stderr: "message\n" })
      expect(Reflect.get(reason, "exitCode")).toBeUndefined()
    }))
})

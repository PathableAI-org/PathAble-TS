import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { readFileSync, utimesSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
  createRepository,
  folder,
  here,
  inherited,
  outside,
  run,
  runOverriding,
  runWith,
  script,
  there,
  ways
} from "./setup.js"

/** Variables that make Git take a setting from its environment. */
const setting = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "example.key", GIT_CONFIG_VALUE_0: "from the environment" }

describe("git.run takes from the settings", () => {
  const cases = [
    { args: ["rev-parse", "--show-toplevel"], expected: here, field: "the folder", settings: { folder: here } },
    {
      args: ["config", "example.key"],
      expected: "from the command",
      field: "the program and its arguments",
      settings: { command: ["git", "-c", "example.key=from the command"] }
    },
    {
      args: ["config", "example.key"],
      expected: "from the environment",
      field: "the variables",
      settings: { env: setting }
    }
  ] as const

  it.effect.each(ways.flatMap((way) => cases.map((example) => ({ ...way, ...example }))))(
    "$field, given to $way",
    ({ args, expected, settings, using }) =>
      Effect.gen(function*() {
        expect((yield* using(settings, args)).text).toBe(`${expected}\n`)
      }),
    { fails: true }
  )

  it.effect.fails("the variables to remove from those it inherits", () =>
    Effect.gen(function*() {
      const answer = runWith({ env: { EXAMPLE: undefined } }, script("echo ${EXAMPLE-removed}"))
      expect((yield* inherited({ env: { EXAMPLE: "inherited" } }, answer)).text).toBe("removed\n")
    }))
})

describe("git.run and the variables that tell Git where a repository is", () => {
  const git = join(there, ".git")
  const locations = [
    { args: ["rev-parse", "--git-dir"], here: ".git", there: git, value: git, variable: "GIT_DIR" },
    { args: ["rev-parse", "--git-common-dir"], here: ".git", there: git, value: git, variable: "GIT_COMMON_DIR" },
    { args: ["rev-parse", "--show-toplevel"], here, there, value: there, variable: "GIT_WORK_TREE" },
    {
      args: ["rev-parse", "--git-path", "index"],
      here: ".git/index",
      there: join(git, "index"),
      value: join(git, "index"),
      variable: "GIT_INDEX_FILE"
    },
    {
      args: ["rev-parse", "--git-path", "objects"],
      here: ".git/objects",
      there: join(git, "objects"),
      value: join(git, "objects"),
      variable: "GIT_OBJECT_DIRECTORY"
    },
    {
      // Git reports the other places where it looks for commits only here, among several counts.
      args: script("git count-objects -v | sed -n 's/^alternate: //p' | grep . || echo none"),
      here: "none",
      there: join(git, "objects"),
      value: join(git, "objects"),
      variable: "GIT_ALTERNATE_OBJECT_DIRECTORIES"
    }
  ]

  it.effect.each(locations)(
    "ignores an inherited $variable when a folder is named",
    (location) =>
      Effect.gen(function*() {
        const env = { [location.variable]: location.value }
        const { text } = yield* inherited({ env }, runWith({ folder: here }, location.args))
        expect(text).toBe(`${location.here}\n`)
      }),
    { fails: true }
  )

  it.effect.fails("ignores an inherited GIT_DIR when only withSettings names a folder", () =>
    Effect.gen(function*() {
      const answer = runOverriding({ folder: here }, ["rev-parse", "--git-dir"])
      expect((yield* inherited({ env: { GIT_DIR: git } }, answer)).text).toBe(".git\n")
    }))

  it.effect.each(locations)(
    "follows an inherited $variable when no folder is named",
    (location) =>
      Effect.gen(function*() {
        const env = { [location.variable]: location.value }
        const { text } = yield* inherited({ cwd: here, env }, runWith(undefined, location.args))
        expect(text).toBe(`${location.there}\n`)
      }),
    { fails: true }
  )

  it.effect.each(locations)(
    "follows a $variable from the settings, also when a folder is named",
    (location) =>
      Effect.gen(function*() {
        const env = { [location.variable]: location.value }
        const { text } = yield* runWith({ env, folder: here }, location.args)
        expect(text).toBe(`${location.there}\n`)
      }),
    { fails: true }
  )

  it.effect.fails("keeps the inherited variables that hold Git settings when a folder is named", () =>
    Effect.gen(function*() {
      const { text } = yield* inherited({ env: setting }, run(["config", "example.key"]))
      expect(text).toBe("from the environment\n")
    }))
})

describe("git.run makes Git", () => {
  it.effect.each([true, false])(
    "follow a person's own display settings, each set to %s",
    (value) =>
      Effect.gen(function*() {
        const names = ["color.ui", "core.quotePath", "diff.renames", "status.renames", "status.short"]
        const HOME = folder(`personal-${String(value)}`)
        writeFileSync(
          join(HOME, ".gitconfig"),
          names.map((name) => `[${name.replace(".", "] ")} = ${String(value)}\n`).join("")
        )
        const seen = yield* Effect.forEach(names, (name) => inherited({ env: { HOME } }, run(["config", name])))
        expect(seen.map(({ text }) => text)).toStrictEqual(names.map(() => `${String(value)}\n`))
      }),
    { fails: true }
  )

  it.effect.fails("take no optional lock", () =>
    Effect.gen(function*() {
      const path = folder("optional-lock")
      createRepository(path)
      const index = join(path, ".git/index")
      const before = readFileSync(index)
      // Git would now take the lock to record the new time of the file.
      utimesSync(join(path, "file"), 0, 0)
      yield* runWith({ folder: path }, ["status"])
      expect(readFileSync(index).equals(before)).toBe(true)
    }))

  it.effect.fails("fail where it would ask for a password in the terminal", () =>
    Effect.gen(function*() {
      const stdin = "protocol=https\nhost=example.com\n\n"
      const { reason } = yield* Effect.flip(run(["credential", "fill"], { stdin }))
      // Without a terminal, Git fails to ask as well, with another message.
      expect(reason).toMatchObject({
        _tag: "GitFailed",
        stderr: expect.stringContaining("terminal prompts disabled") as unknown
      })
    }))

  // The machine may not have Git's translations, so this looks at the language that Git is asked for. No locale, C and
  // POSIX make Git ignore LANGUAGE everywhere, and C.UTF-8 only with some versions of the C library.
  it.effect.fails("write its messages in English", () =>
    Effect.gen(function*() {
      const env = { LANG: "fr_FR.UTF-8", LANGUAGE: "fr", LC_ALL: "fr_FR.UTF-8", LC_MESSAGES: "fr_FR.UTF-8" }
      const answer = runWith({ folder: outside }, script("echo \"${LC_ALL:-${LC_MESSAGES:-$LANG}} $LANGUAGE\""))
      expect((yield* inherited({ env }, answer)).text).toMatch(
        /^(?:(?:C|POSIX|) .*|(?:C\.(?:UTF-8|utf8)|en\S*) (?:en\S*)?)\n$/
      )
    }))
})

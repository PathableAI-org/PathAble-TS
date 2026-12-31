import { beforeAll, describe, expect, it } from "@effect/vitest"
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

  it.effect.fails("those of Git.layer that withSettings does not override", () =>
    Effect.gen(function*() {
      const base = { env: { FIRST: "layer", SECOND: "layer" }, folder: here }
      const { text } = yield* runOverriding({ env: { SECOND: "call" } }, script("echo $FIRST $SECOND $(pwd)"), base)
      expect(text).toBe(`layer call ${here}\n`)
    }))

  it.effect.fails("the variables to remove from those it inherits", () =>
    Effect.gen(function*() {
      const answer = runWith({ env: { EXAMPLE: undefined } }, script("echo ${EXAMPLE-removed}"))
      expect((yield* inherited({ env: { EXAMPLE: "inherited" } }, answer)).text).toBe("removed\n")
    }))
})

describe("git.run and the variables that tell Git where a repository is", () => {
  const git = join(there, ".git")
  const shallow = join(outside, "shallow")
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
    },
    // These two files cut or change the history of one repository.
    {
      args: ["rev-parse", "--is-shallow-repository"],
      here: "false",
      there: "true",
      value: shallow,
      variable: "GIT_SHALLOW_FILE"
    },
    {
      args: ["rev-parse", "--git-path", "info/grafts"],
      here: ".git/info/grafts",
      there: join(git, "info/grafts"),
      value: join(git, "info/grafts"),
      variable: "GIT_GRAFT_FILE"
    }
  ]

  beforeAll(() => {
    writeFileSync(shallow, `${"1".repeat(40)}\n`)
  })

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

  it.effect.each([
    { env: setting, variable: "GIT_CONFIG_COUNT" },
    // Git sets this one for the programs it starts.
    { env: { GIT_CONFIG_PARAMETERS: "'example.key'='from the environment'" }, variable: "GIT_CONFIG_PARAMETERS" }
  ])("keeps the Git settings in an inherited $variable when a folder is named", ({ env }) =>
    Effect.gen(function*() {
      const { text } = yield* inherited({ env }, run(["config", "example.key"]))
      expect(text).toBe("from the environment\n")
    }), { fails: true })
})

describe("git.run leaves in effect", () => {
  const names = ["color.ui", "core.quotePath", "diff.noprefix", "diff.renames", "status.renames", "status.short"]
  const sources = [
    { place: "home folder", variables: (path: string) => ({ HOME: path }) },
    {
      place: "machine",
      variables: (path: string) => ({ GIT_CONFIG_NOSYSTEM: "0", GIT_CONFIG_SYSTEM: join(path, ".gitconfig") })
    }
  ]

  it.effect.each(sources.flatMap((source) => [true, false].map((value) => ({ ...source, value }))))(
    "the display settings of a person's $place, each set to $value",
    ({ place, value, variables }) =>
      Effect.gen(function*() {
        const path = folder(`${place}-${String(value)}`)
        const lines = names.map((name) => `[${name.replace(".", "] ")} = ${String(value)}\n`)
        writeFileSync(join(path, ".gitconfig"), lines.join(""))
        const env = variables(path)
        const seen = yield* Effect.forEach(names, (name) => inherited({ env }, run(["config", name])))
        expect(seen.map(({ text }) => text)).toStrictEqual(names.map(() => `${String(value)}\n`))
      }),
    { fails: true }
  )
})

describe("git.run makes Git", () => {
  /** Variables that ask for the opposite of what the tests expect. */
  const contrary = {
    GIT_OPTIONAL_LOCKS: "1",
    GIT_TERMINAL_PROMPT: "1",
    LANG: "fr_FR.UTF-8",
    LANGUAGE: "fr",
    LC_ALL: "fr_FR.UTF-8",
    LC_MESSAGES: "fr_FR.UTF-8"
  }
  const circumstances = [
    { circumstance: "when no folder is named", settings: () => ({}) },
    { circumstance: "when a folder is named", settings: (path: string) => ({ folder: path }) },
    {
      circumstance: "against the variables in the settings",
      settings: (path: string) => ({ env: contrary, folder: path })
    }
  ]

  it.effect.each(circumstances)(
    "take no optional lock, $circumstance",
    ({ circumstance, settings }) =>
      Effect.gen(function*() {
        const path = folder(`lock ${circumstance}`)
        createRepository(path)
        const index = join(path, ".git/index")
        const before = readFileSync(index)
        // Git would now take the lock to record the new time of the file.
        utimesSync(join(path, "file"), 0, 0)
        yield* inherited({ cwd: path, env: contrary }, runWith(settings(path), ["status"]))
        expect(readFileSync(index).equals(before)).toBe(true)
      }),
    { fails: true }
  )

  it.effect.each(circumstances)(
    "fail where it would ask for a password in the terminal, $circumstance",
    ({ settings }) =>
      Effect.gen(function*() {
        const stdin = "protocol=https\nhost=example.com\n\n"
        const answer = runWith(settings(here), ["credential", "fill"], { stdin })
        const { reason } = yield* Effect.flip(inherited({ cwd: here, env: contrary }, answer))
        // Without a terminal, Git fails to ask as well, with another message.
        expect(reason).toMatchObject({
          _tag: "GitFailed",
          stderr: expect.stringContaining("terminal prompts disabled") as unknown
        })
      }),
    { fails: true }
  )

  // The machine may not have Git's translations, so this looks at the language that Git is asked for. No locale, C and
  // POSIX make Git ignore LANGUAGE everywhere, and C.UTF-8 only with some versions of the C library.
  it.effect.each(circumstances)(
    "write its messages in English, $circumstance",
    ({ settings }) =>
      Effect.gen(function*() {
        const answer = runWith(settings(here), script("echo \"${LC_ALL:-${LC_MESSAGES:-$LANG}} $LANGUAGE\""))
        expect((yield* inherited({ cwd: here, env: contrary }, answer)).text).toMatch(
          /^(?:(?:C|POSIX|) .*|(?:C\.(?:UTF-8|utf8)|en\S*) (?:en\S*)?)\n$/
        )
      }),
    { fails: true }
  )
})

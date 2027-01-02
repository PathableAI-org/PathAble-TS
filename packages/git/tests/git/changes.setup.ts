import { Effect, Schema } from "effect"
import { type ChangesOptions, makeChanges } from "../../src/git/changes.js"
import type { Git } from "../../src/index.js"
import { type Answer, type Call, testRun } from "./test-run.js"

/** What Git answers to each command. Its key is the call, as {@link keyOf} writes it. */
export type Answers = Readonly<Record<string, string | Answer>>

const root = "/the/repository"

/**
 * A call as text: its arguments with spaces between them, after the folder in the repository that it is for, if any.
 * That folder is a setting, because `run` then also removes the variables that name the outer repository. Git's `-C`
 * does not.
 */
export const keyOf = ({ args, settings: { folder } }: Call): string => {
  const command = args.filter((argument) => argument !== "--no-optional-locks").join(" ")
  if (folder === undefined) return command
  return folder.startsWith(`${root}/`)
    ? `(in ${folder.slice(root.length + 1).replace(/\/$/, "")}) ${command}`
    : `(in a folder that is not the repository's: ${folder}) ${command}`
}

/** What is wrong with the surroundings of a call. */
const mistakeIn = ({ args, settings: { env = {} } }: Call) =>
  // A partial clone downloads what it lacks, unless every protocol is forbidden.
  env.GIT_ALLOW_PROTOCOL !== "none"
    ? "may download"
    // Git then updates the index, and another Git command fails while that is locked.
    : args.includes("diff") && env.GIT_OPTIONAL_LOCKS !== "0" && !args.includes("--no-optional-locks")
    ? "may lock the index"
    : undefined

/**
 * A `run` that knows only these answers. Any other command ends the test, so a method must ask exactly these. So does a
 * command that may download or lock.
 */
export const runWithAnswers = (answers: Answers) =>
  testRun((call) => {
    const key = keyOf(call)
    const answer = Object.hasOwn(answers, key) ? answers[key] : undefined
    if (answer === undefined) return Effect.die(new Error(`There is no answer to: git ${key}`))
    const mistake = mistakeIn(call)
    if (mistake !== undefined) return Effect.die(new Error(`This command ${mistake}: git ${key}`))
    return Effect.succeed(typeof answer === "string" ? { stdout: answer } : answer)
  })

/** Calls `changes` on a given `run`. Every test calls it here, so that a change to how it is built touches one place. */
export const changesWith = (run: Git["Service"]["run"], options?: ChangesOptions) => makeChanges(run)(options)

/** Calls `changes` where Git gives these answers. */
export const ask = (answers: Answers, options?: ChangesOptions) => changesWith(runWithAnswers(answers).run, options)

/** A commit ID, made of one repeated digit. */
export const id = (digit: string) => digit.repeat(40)

/** Any number of IDs that differ, each of SHA-1 or of the longer SHA-256. */
export const Ids = Schema.Array(Schema.Union([
  Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/)),
  Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
])).check(Schema.isUnique())

/** The answer of a command that finds nothing. */
export const nothing: Answer = { exitCode: 1 }

/**
 * The command that looks up the commit that a name leads to. No other command may hold the name, because Git has options
 * that write files, and reads none after `--end-of-options`.
 */
export const lookUp = (name: string) => `rev-parse --verify --quiet --end-of-options ${name}^{commit}`

/** The command that lists what differs between two trees, or the trees of two commits. */
export const compare = (before: string, after: string) =>
  `diff-tree -r -z --raw --no-renames --ignore-submodules=none ${before} ${after}`

/** The command that lists the commits without a parent that a later branch point of two commits could be behind. */
export const firstCommits = (commits: readonly [string, string], points: readonly string[]) =>
  ["rev-list", "--max-parents=0", ...commits, "--not", ...points].join(" ")

/** The command that says whether a clone lacks a part of the history. */
export const isShallow = "rev-parse --is-shallow-repository"

/** The command that shows a commit as it was written, with the parents that the clone may lack. */
export const show = (commit: string) => `cat-file commit ${commit}`

/** A commit as Git stores it. Its message says what a line about a parent does. */
export const written = (parents: readonly string[]) =>
  [
    `tree ${id("0")}`,
    ...parents.map((parent) => `parent ${parent}`),
    "author Someone <someone@example.com> 0 +0000",
    "committer Someone <someone@example.com> 0 +0000",
    "",
    `parent ${id("0")}`,
    ""
  ].join("\n")

/** The command that lists what differs between a commit, or a tree, and the files that Git tracks in the folder. */
export const compareFolder = (before: string) =>
  `diff --raw -z --no-renames --no-relative --ignore-submodules=dirty ${before} --`

/** The command that lists the files that Git neither tracks nor ignores, from the root of the repository. */
export const newFiles = "ls-files -z --others --exclude-standard --full-name :/"

/** The command that looks for a commit in a nested repository. */
export const nestedHead = (path: string) => `(in ${path}) rev-parse --verify --quiet HEAD`

/** The command that gives the ID of a tree without files, which depends on the repository. */
export const emptyTree = "hash-object -t tree --stdin"

/** What Git writes for one path that differs. Only the letter and the path matter to `changes`. */
export const entry = (letter: string, path: string, mode = "100644") =>
  `:${mode} ${mode} ${id("0")} ${id("0")} ${letter}\0${path}\0`

/** The answers about a repository that is not a shallow clone and whose folder holds no new file. */
export const repository: Answers = {
  "rev-parse --show-toplevel": `${root}\n`,
  [isShallow]: "false\n",
  [newFiles]: ""
}

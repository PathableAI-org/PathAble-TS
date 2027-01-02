import * as NodeServices from "@effect/platform-node/NodeServices"
import { Effect, Schema } from "effect"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, isAbsolute, join } from "node:path"
import { type ChangesOptions, makeChanges } from "../../src/git/changes.js"
import { type Git, GitError } from "../../src/index.js"
import { type Answer, type Call, testRun } from "./test-run.js"

/** What Git answers to each command, or how `run` fails. Its key is the arguments, as {@link keyOf} writes them. */
export type Answers = Readonly<Record<string, string | Answer | GitError | ((call: Call) => string | Answer)>>

/** The folders that stand for a linked worktree, whose index, objects and list of cuts are not in `.git`. No Git runs. */
export interface Folder {
  /** The folder that Git works in. */
  readonly root: string
  /** Where Git keeps its own files. */
  readonly store: string
}

/**
 * A command as text: its arguments with spaces between them. The settings before it (`-c`) are left out, and the folder
 * of the repository is written as `.`, as in `-C . write-tree`.
 */
export const keyOf = ({ root }: Pick<Folder, "root">, args: readonly string[]): string => {
  const [first = "", second = "", ...rest] = args
  if (first === "-c") return keyOf({ root }, rest)
  return [first, second, ...rest]
    .slice(0, args.length)
    .map((argument) =>
      argument === root ? "." : argument.startsWith(`${root}/`) ? argument.slice(root.length + 1) : argument
    )
    .join(" ")
}

/** What a command is told about where Git keeps its index and its objects, and about downloads. */
export const envOf = ({ settings: { env = {} } }: Call) => ({
  index: env.GIT_INDEX_FILE ?? "",
  objects: env.GIT_OBJECT_DIRECTORY ?? "",
  otherObjects: env.GIT_ALTERNATE_OBJECT_DIRECTORIES,
  protocols: env.GIT_ALLOW_PROTOCOL
})

/** What is wrong with the surroundings of a command, where `tree` is the folder as it is now. */
const mistakeIn = ({ root, store }: Folder, key: string, tree: string, call: Call) => {
  const { index, objects, otherObjects, protocols } = envOf(call)
  const isOutside = (path: string) => isAbsolute(path) && !path.startsWith(root) && !path.startsWith(store)
  const stages = key.startsWith("-C . ")
  const needsObjects = stages || (key.startsWith("diff-tree") && key.includes(tree))
  const rules = [
    // A partial clone downloads what it lacks, unless every protocol is forbidden.
    { mistake: "may download", isKept: protocols === "none" },
    { mistake: "uses the real index", isKept: !stages || isOutside(index) },
    // Otherwise Git may write a part of the index into `.git`.
    {
      mistake: "may split the index",
      isKept: !stages || call.args.join(" ").includes("-c core.splitIndex=false")
    },
    // Git reads a quoted path, because a folder's name may hold the character that separates two of them.
    {
      mistake: "does not find the new objects beside the real ones",
      isKept: !needsObjects || (isOutside(objects) && otherObjects === JSON.stringify(join(store, "objects")))
    }
  ]
  return rules.find(({ isKept }) => !isKept)?.mistake
}

/**
 * A `run` that knows only these answers. Any other command ends the test, so a method must ask exactly these. So does a
 * command that may download, and one that works on the folder as it is now without the temporary index and objects.
 */
export const runWithAnswers = (folder: Folder, answers: Answers) =>
  testRun((call) => {
    const key = keyOf(folder, call.args)
    const answer = Object.hasOwn(answers, key) ? answers[key] : undefined
    if (answer === undefined) return Effect.die(new Error(`There is no answer to: git ${key}`))
    const tree = answers["-C . write-tree"]
    const mistake = mistakeIn(folder, key, typeof tree === "string" ? tree.trim() : "no tree", call)
    if (mistake !== undefined) return Effect.die(new Error(`This command ${mistake}: git ${key}`))
    if (Schema.is(GitError)(answer)) return Effect.fail(answer)
    const answered = typeof answer === "function" ? answer(call) : answer
    return Effect.succeed(typeof answered === "string" ? { stdout: answered } : answered)
  })

/** Calls `changes` on a given `run`. Every test calls it here, so that a change to how it is built touches one place. */
export const changesWith = (run: Git["Service"]["run"], options?: ChangesOptions) => makeChanges(run)(options)

/** Files of the folder, by path. Those under `store/` are where Git keeps its own. */
export type Files = Readonly<Record<string, string | Uint8Array>>

/** Writes files into a temporary folder that is removed after the test, and does something there. */
export const withFolder = <A, E, R>(files: Files, use: (folder: Folder) => Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync((): Folder => {
      const both = realpathSync(mkdtempSync(join(tmpdir(), "changes-")))
      const [root, store] = [join(both, "folder"), join(both, "store")]
      mkdirSync(store)
      for (const [name, content] of Object.entries({ ".git": `gitdir: ${store}\n`, ...files })) {
        const path = name.startsWith("store/") ? join(both, name) : join(root, name)
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, content)
      }
      return { root, store }
    }),
    use,
    ({ root }) =>
      Effect.sync(() => {
        rmSync(dirname(root), { force: true, recursive: true })
      })
  ).pipe(Effect.provide(NodeServices.layer))

/** Calls `changes` in a folder with these files, where Git gives these answers. */
export const ask = (
  answers: (folder: Folder) => Answers,
  options?: ChangesOptions,
  files: Files = {}
) => withFolder(files, (folder) => changesWith(runWithAnswers(folder, answers(folder)).run, options))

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

/** The command that gives the ID of a tree without files, which depends on the repository. */
export const emptyTree = "hash-object -t tree --stdin"

/** What Git writes for one path that differs. Only the letter and the path matter to `changes`. */
export const entry = (letter: string, path: string, mode = "100644") =>
  `:${mode} ${mode} ${id("0")} ${id("0")} ${letter}\0${path}\0`

/** The command that asks where Git keeps a file of its own, and the answer. */
const place = ({ store }: Folder, name: string) => ({
  [`rev-parse --path-format=absolute --git-path ${name}`]: `${store}/${name}\n`
})

/** The answers about the repository itself. The file `store/shallow` lists the commits whose parents a clone lacks. */
export const places = (folder: Folder): Answers => place(folder, "shallow")

/** The answers while the folder as it is becomes a tree with the given ID. */
export const folderAs = (folder: Folder, tree: string): Answers => ({
  ...place(folder, "index"),
  ...place(folder, "objects"),
  "rev-parse --show-toplevel": `${folder.root}\n`,
  "-C . ls-files -z -t": "",
  "-C . update-index -z --no-skip-worktree --stdin": "",
  "-C . ls-files -z --others --exclude-standard": "",
  "-C . add --all --sparse --pathspec-from-file=- --pathspec-file-nul": "",
  "-C . write-tree": `${tree}\n`
})

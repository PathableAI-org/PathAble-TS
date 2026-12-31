import { execFile, execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"

const executable = resolve(import.meta.dirname, "../../dist/cli.js")

/** Outside this checkout, so that no command in a test can reach the repository that holds this package. */
const root = mkdtempSync(join(tmpdir(), "e2e-"))
const home = join(root, "home")
mkdirSync(home)

/** Everything a process gets. Of the person's own variables and settings, only the search path. */
const environment = { GIT_CONFIG_NOSYSTEM: "1", HOME: home, LC_ALL: "C.UTF-8", PATH: process.env.PATH ?? "" }

const someone = { date: "2026-01-01T00:00:00Z", email: "someone@example.com", name: "Someone" }
const identity = {
  GIT_AUTHOR_DATE: someone.date,
  GIT_AUTHOR_EMAIL: someone.email,
  GIT_AUTHOR_NAME: someone.name,
  GIT_COMMITTER_DATE: someone.date,
  GIT_COMMITTER_EMAIL: someone.email,
  GIT_COMMITTER_NAME: someone.name
}

/** A real repository in a temporary folder. Every step throws when it fails. */
interface Repository {
  /** Writes files and commits everything in the folder. */
  readonly commit: (contents: Readonly<Record<string, string>>) => void
  /** Runs `git` in the repository and returns its output. */
  readonly git: (...args: readonly string[]) => string
  readonly path: string
  /** Writes each content to the file at its path in the repository. */
  readonly write: (contents: Readonly<Record<string, string>>) => void
}

const open = (path: string): Repository => {
  const git = (...args: readonly string[]) =>
    execFileSync("git", args, {
      cwd: path,
      encoding: "utf8",
      env: { ...environment, ...identity },
      stdio: "pipe"
    }).trim()
  const write = (contents: Readonly<Record<string, string>>) => {
    for (const [name, content] of Object.entries(contents)) {
      const file = join(path, name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, content)
    }
  }
  const commit = (contents: Readonly<Record<string, string>>) => {
    write(contents)
    git("add", "--all")
    git("commit", "--quiet", "--message", "A commit")
  }
  return { commit, git, path, write }
}

/** Creates a repository without a commit, on the branch `main`. */
const createRepository = (): Repository => {
  const repository = open(mkdtempSync(join(root, "repository-")))
  repository.git("init", "--quiet", "--initial-branch=main")
  return repository
}

/** Clones every branch of a repository, with only the newest `depth` commits of each, and without what only a tag names. */
const cloneNewest = (origin: Repository, depth: number): Repository => {
  const clone = open(mkdtempSync(join(root, "clone-")))
  // Git ignores the depth for a plain path.
  const limits = [`--depth=${String(depth)}`, "--no-single-branch", "--no-tags"]
  clone.git("clone", "--quiet", ...limits, `file://${origin.path}`, ".")
  return clone
}

/**
 * Changes a committed file so that only its content tells Git about it: the size and every time that Git compares stay
 * the same, as they can when an edit follows a commit at once. Git then reads the file, because its record of the file,
 * the index, is no newer than the file. A copy of the index that has a later time loses that.
 */
const editUnnoticed = (repository: Repository, name: string, content: string) => {
  const time = new Date(someone.date)
  const file = join(repository.path, name)
  // The one time that Git compares and nothing can set.
  repository.git("config", "core.trustctime", "false")
  utimesSync(file, time, time)
  repository.git("update-index", "--refresh")
  writeFileSync(file, content)
  utimesSync(file, time, time)
  utimesSync(join(repository.path, ".git/index"), time, time)
}

const removeRepositories = () => {
  rmSync(root, { force: true, maxRetries: 5, recursive: true })
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return `not JSON: ${text}`
  }
}

/** The cause that a failure names, or all of a failure that names none. */
const causeIn = (failure: unknown): unknown =>
  typeof failure === "object" && failure !== null && "cause" in failure ? failure.cause : failure

/**
 * Asks the built executable, in a process of its own, which paths changed, and returns its answer or the cause of its
 * failure. It never throws, so that a scenario tagged `@fails` reaches its comparison.
 */
const changes = (repository: Repository, ...args: readonly string[]) =>
  new Promise<object>((done) => {
    const options = { cwd: repository.path, env: environment, timeout: 20_000 }
    const child = execFile(
      process.execPath,
      [executable, "changes", "--json", ...args],
      options,
      (_error, stdout, stderr) => {
        if (child.exitCode === 0) {
          done({ answer: parse(stdout), succeeded: true })
          return
        }
        done({ cause: causeIn(parse(stderr)), stdout, succeeded: false })
      }
    )
  })

export { changes, cloneNewest, createRepository, editUnnoticed, removeRepositories, type Repository }

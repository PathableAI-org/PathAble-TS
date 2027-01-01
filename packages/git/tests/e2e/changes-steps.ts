import { After, AfterAll, type DataTable, Given, Then } from "quickpickle"
import { expect } from "vitest"
import { removeApplications } from "./applications.js"
import type { Result } from "./machine.js"
import { cloneNewest, createRepository, editUnnoticed, removeRepositories } from "./repository.js"
import type { World } from "./world.js"

/** What every added file holds, so that a deleted and an added file look like a file that moved. */
const added = "new"

// Commits

Given("a new repository", (world: World) => {
  world.repository = createRepository()
})

Given("a commit that adds {string}", (world: World, name: string) => {
  world.repository.commit({ [name]: added })
})

Given("a commit that adds {string} and {string}", (world: World, first: string, second: string) => {
  world.repository.commit({ [first]: added, [second]: added })
})

Given("a commit that changes {string}", (world: World, name: string) => {
  world.changesCommitted += 1
  world.repository.commit({ [name]: `change ${String(world.changesCommitted)}` })
})

Given("a merge of {string}", (world: World, name: string) => {
  world.repository.git("merge", "--quiet", "--no-edit", name)
})

// `git merge` refuses this one, because the current commit already contains the other.
Given("a merge of the older commit {string} that changes nothing", (world: World, name: string) => {
  const { git } = world.repository
  git("reset", "--soft", git("commit-tree", "HEAD^{tree}", "-p", "HEAD", "-p", name, "-m", "A merge"))
})

// Names of commits

Given("a new branch {string} is checked out", (world: World, name: string) => {
  world.repository.git("switch", "--quiet", "--create", name)
})

Given("a new branch {string} without any history is checked out", (world: World, name: string) => {
  world.repository.git("switch", "--quiet", "--orphan", name)
})

Given("the branch {string} is checked out", (world: World, name: string) => {
  world.repository.git("switch", "--quiet", name)
})

Given("the commit {string} is checked out", (world: World, name: string) => {
  world.repository.git("switch", "--quiet", "--detach", name)
})

Given("a branch {string} at {string}", (world: World, name: string, commit: string) => {
  world.repository.git("branch", name, commit)
})

Given("a tag {string} at {string}", (world: World, name: string, commit: string) => {
  world.repository.git("tag", name, commit)
})

Given("a tag {string} with a message at {string}", (world: World, name: string, commit: string) => {
  world.repository.git("tag", "--annotate", "--message", "A tag", name, commit)
})

// Files in the folder

Given("the new file {string}", (world: World, name: string) => {
  world.repository.write({ [name]: added })
})

Given("an edit of {string}", (world: World, name: string) => {
  world.repository.write({ [name]: "edited" })
})

Given("an edit of {string} that keeps its size and times", (world: World, name: string) => {
  editUnnoticed(world.repository, name, "old")
})

Given("{string} is staged", (world: World, name: string) => {
  world.repository.git("add", name)
})

Given("{string} in the folder is put back as it is in {string}", (world: World, name: string, commit: string) => {
  world.repository.git("restore", `--source=${commit}`, "--worktree", name)
})

// Clones

Given("a clone with only the newest {int} commit(s) of each branch", (world: World, depth: number) => {
  world.repository = cloneNewest(world.repository, depth)
})

// The outcome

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

/** What `bun --bun` adds to standard error when the command that it started fails. */
const bunsOwnLine = /error: "pathable-git" exited with code \d+\s*$/

/** The answer, or the cause of the failure. It never throws, so that a scenario tagged `@fails` reaches its comparison. */
const outcome = ({ status, stderr, stdout }: Result): object =>
  status === 0
    ? { answer: parse(stdout), succeeded: true }
    : { cause: causeIn(parse(stderr.replace(bunsOwnLine, ""))), stdout, succeeded: false }

const compare = (world: World, expected: object) => {
  world.compared = true
  expect(outcome(world.result)).toEqual(expected)
}

Then("it lists these changes:", (world: World, table: DataTable) => {
  compare(world, { answer: table.hashes(), succeeded: true })
})

Then("it lists no changes", (world: World) => {
  compare(world, { answer: [], succeeded: true })
})

// Without the cause, these would pass already: the executable fails because it does not know the command.
Then("it fails with the cause {string}", (world: World, cause: string) => {
  compare(world, { cause, stdout: "", succeeded: false })
})

// In a scenario tagged `@fails`, a step that breaks or that nothing defines would look like the expected failure.
const unfinished: string[] = []

After("@fails", (world: World) => {
  if (!world.compared) unfinished.push(`${world.info.scenario}: ${world.info.errors.map(String).join(", ")}`)
  return Promise.resolve()
})

AfterAll(() => {
  removeRepositories()
  removeApplications()
  if (unfinished.length > 0) throw new Error(`These never compared an outcome:\n${unfinished.join("\n")}`)
  return Promise.resolve()
})

import { join } from "node:path"
import { After, AfterAll, type DataTable, Given, Then, When } from "quickpickle"
import { expect } from "vitest"
import { install, removeApplications } from "./applications.js"
import { changes, cloneNewest, createRepository, editUnnoticed, removeRepositories } from "./repository.js"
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

// The command

/** Runs a command line such as `changes main --uncommitted`. */
const run = async (world: World, line: string) => {
  const [command, ...args] = line.split(" ").filter((word) => word !== "")
  if (command !== "changes") throw new Error(`No step runs the command: ${line}`)
  const { folder } = await install("pnpm", "7.3.1")
  world.outcome = await changes(join(folder, "node_modules/.bin/pathable-git"), world.repository, ...args)
}

When("I run {string}", run)

When("I run {string} with the full ID of {string}", async (world: World, line: string, name: string) => {
  await run(world, `${line} ${world.repository.git("rev-parse", name)}`)
})

When("I run {string} with the short ID of {string}", async (world: World, line: string, name: string) => {
  await run(world, `${line} ${world.repository.git("rev-parse", "--short", name)}`)
})

// The outcome

const compare = (world: World, expected: object) => {
  world.compared = true
  expect(world.outcome).toEqual(expected)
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

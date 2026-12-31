import { afterAll, beforeAll, expect, test, vi } from "vitest"
import {
  changes,
  cloneNewest,
  createRepository,
  editUnnoticed,
  removeRepositories,
  type Repository
} from "./repository.js"

vi.setConfig({ hookTimeout: 60_000, testTimeout: 30_000 })

/**
 * The repository of the examples in GIT-LIST-001. The current branch, `topic`, split from `main` at the tag `split` and
 * changed `a.txt`, and `main` has since added `c.txt`. The commit at `split` has a parent, which a clone can lack.
 */
const createSplit = (): Repository => {
  const repository = createRepository()
  repository.commit({ "a.txt": "oldest", "same.txt": "old" })
  repository.commit({ "a.txt": "old" })
  repository.git("tag", "split")
  repository.git("switch", "--quiet", "--create", "topic")
  repository.commit({ "a.txt": "changed" })
  repository.git("switch", "--quiet", "main")
  repository.commit({ "c.txt": "new" })
  repository.git("switch", "--quiet", "topic")
  return repository
}

/** Each branch has merged the other as it was before, so the last commits before the merges are both branch points. */
const createCrossed = (): Repository => {
  const repository = createSplit()
  repository.git("branch", "main-before", "main")
  repository.git("switch", "--quiet", "main")
  repository.git("merge", "--quiet", "--no-edit", "topic")
  repository.git("switch", "--quiet", "topic")
  repository.git("merge", "--quiet", "--no-edit", "main-before")
  return repository
}

/**
 * A clone that lacks the branch point of `main` and `topic`, and shows an older commit that both contain, because each
 * branch's newest commit has that one as a second parent.
 */
const cloneMisleading = (): Repository => {
  const origin = createRepository()
  const older = origin.commit({ "base.txt": "older" })
  const branchPoint = origin.commit({ "base.txt": "newer" })
  for (const branch of ["main", "topic"]) {
    origin.git("switch", "--quiet", "--detach", branchPoint)
    const own = origin.commit({ [`${branch}.txt`]: "new" })
    const newest = origin.git("commit-tree", `${own}^{tree}`, "-p", own, "-p", older, "-m", "A merge")
    origin.git("branch", "--force", branch, newest)
  }
  origin.git("switch", "--quiet", "main")
  return cloneNewest(origin, 2)
}

/** Every state that a test needs. The changes command only reads, so the tests share them. */
const create = {
  "a clone of the newest commits": () => cloneNewest(createSplit(), 1),
  "a clone of the newest commits with an untracked file": () => {
    const repository = cloneNewest(createSplit(), 1)
    repository.write({ "b.txt": "new" })
    return repository
  },
  "a clone that lacks only what came before the branch point": () => cloneNewest(createSplit(), 2),
  "a clone that shows an older shared commit": cloneMisleading,
  "a committed change undone in the folder": () => {
    const repository = createSplit()
    repository.write({ "a.txt": "old" })
    return repository
  },
  "a new repository with files": () => {
    const repository = createRepository()
    repository.write({ "a.txt": "new", "b.txt": "new" })
    repository.git("add", "a.txt")
    return repository
  },
  "a new repository without files": createRepository,
  "a staged change undone in the folder": () => {
    const repository = createSplit()
    repository.write({ "same.txt": "edited" })
    repository.git("add", "same.txt")
    repository.write({ "same.txt": "old" })
    return repository
  },
  "a staged edit": () => {
    const repository = createSplit()
    repository.write({ "same.txt": "edited" })
    repository.git("add", "same.txt")
    return repository
  },
  "an edit and an untracked file": () => {
    const repository = createSplit()
    repository.write({ "b.txt": "new", "same.txt": "edited" })
    return repository
  },
  "an edit right after the commit": () => {
    const repository = createSplit()
    editUnnoticed(repository, "same.txt", "new")
    return repository
  },
  "an unstaged edit": () => {
    const repository = createSplit()
    repository.write({ "same.txt": "edited" })
    return repository
  },
  "an untracked file": () => {
    const repository = createSplit()
    repository.write({ "b.txt": "new" })
    return repository
  },
  "another commit checked out": () => {
    const repository = createSplit()
    repository.git("tag", "light", "main")
    repository.git("tag", "--annotate", "--message", "A tag", "annotated", "main")
    repository.git("branch", "same.txt", "main")
    repository.git("switch", "--quiet", "--detach", "split")
    return repository
  },
  "everything committed": createSplit,
  "everything committed, on main": () => {
    const repository = createSplit()
    repository.git("switch", "--quiet", "main")
    return repository
  },
  "everything committed, after a merge": () => {
    const repository = createSplit()
    repository.git("merge", "--quiet", "--no-edit", "main")
    return repository
  },
  "everything committed, in the first commit": () => {
    const repository = createRepository()
    repository.commit({ "a.txt": "new", "b.txt": "new" })
    return repository
  },
  "several branch points": createCrossed,
  "separate histories": () => {
    const repository = createSplit()
    repository.git("switch", "--quiet", "--orphan", "separate")
    repository.commit({ "z.txt": "new" })
    repository.git("switch", "--quiet", "topic")
    return repository
  }
} satisfies Record<string, () => Repository>

type State = keyof typeof create

const repositories = new Map<State, Repository>()

const inState = (state: State): Repository => {
  const repository = repositories.get(state)
  if (repository === undefined) throw new Error(`No repository for: ${state}`)
  return repository
}

/** Names of the commit that `main` is at, in the repository with another commit checked out. */
const namesOfMain = new Map<string, string>()

// Set-up that breaks here fails the whole file. Inside a test marked `fails` it would look like the expected failure.
beforeAll(() => {
  for (const state of Object.keys(create) as State[]) repositories.set(state, create[state]())
  const { git } = inState("another commit checked out")
  namesOfMain
    .set("a branch", "main")
    .set("a full ID", git("rev-parse", "main"))
    .set("a short ID", git("rev-parse", "--short", "main"))
    .set("a tag", "light")
    .set("a tag with a message", "annotated")
    .set("a branch named like a file", "same.txt")
    .set("a name relative to a branch", "main~0")
})

afterAll(removeRepositories)

const added = (path: string) => ({ change: "added", path })
const deleted = (path: string) => ({ change: "deleted", path })
const modified = (path: string) => ({ change: "modified", path })
const answers = (...answer: readonly object[]) => ({ answer, succeeded: true })

// Without the cause, these would pass already: the executable fails because it does not know the command.
const fails = (cause: string) => ({ cause, stdout: "", succeeded: false })

test.concurrent.fails.for<[State, object]>([
  ["an untracked file", answers(added("b.txt"))],
  ["an unstaged edit", answers(modified("same.txt"))],
  ["a staged edit", answers(modified("same.txt"))],
  ["an edit right after the commit", answers(modified("same.txt"))],
  ["a clone of the newest commits with an untracked file", answers(added("b.txt"))]
])(
  "GIT-LIST-001.1: without arguments it compares the current commit with the uncommitted work: %s",
  async ([state, expected]) => {
    expect(await changes(inState(state))).toEqual(expected)
  }
)

test.concurrent.fails.for<[State, object]>([
  ["everything committed", answers(modified("a.txt"))],
  ["a staged change undone in the folder", answers(modified("a.txt"))],
  ["a clone that lacks only what came before the branch point", answers(modified("a.txt"))],
  ["everything committed, after a merge", answers(added("c.txt"))],
  ["everything committed, in the first commit", answers(added("a.txt"), added("b.txt"))]
])(
  "GIT-LIST-001.2: without arguments or uncommitted work it shows what the current commit changed: %s",
  async ([state, expected]) => {
    expect(await changes(inState(state))).toEqual(expected)
  }
)

test.concurrent.fails.for<[State, string[], object]>([
  ["a new repository with files", [], answers(added("a.txt"), added("b.txt"))],
  ["a new repository with files", ["--uncommitted"], answers(added("a.txt"), added("b.txt"))],
  ["a new repository without files", [], answers()],
  ["a new repository without files", ["--uncommitted"], answers()]
])("GIT-LIST-001.3: without a current commit every file is added: %s %j", async ([state, args, expected]) => {
  expect(await changes(inState(state), ...args)).toEqual(expected)
})

test.concurrent.fails("GIT-LIST-001.4: one commit is compared with the current commit", async () => {
  const outcome = await changes(inState("an edit and an untracked file"), "main")
  expect(outcome).toEqual(answers(modified("a.txt"), deleted("c.txt")))
})

test.concurrent.fails("GIT-LIST-001.5: the first of two commits is compared with the second", async () => {
  const outcome = await changes(inState("another commit checked out"), "topic", "main")
  expect(outcome).toEqual(answers(modified("a.txt"), added("c.txt")))
})

test.concurrent.fails.for<[State, string]>([
  ["an edit and an untracked file", "main"],
  ["a clone that lacks only what came before the branch point", "origin/main"]
])(
  "GIT-LIST-001.6: with the split option, the branch point is compared with the current commit: %s",
  async ([state, commit]) => {
    expect(await changes(inState(state), commit, "--merge-base")).toEqual(answers(modified("a.txt")))
  }
)

// On `main`, the current commit is neither the branch point nor the second commit, so using it for either shows.
test.concurrent.fails.for<[State, string, string]>([
  ["everything committed, on main", "main", "topic"],
  ["a clone that lacks only what came before the branch point", "origin/main", "origin/topic"]
])(
  "GIT-LIST-001.7: with the split option, the branch point is compared with the second commit: %s",
  async ([state, first, second]) => {
    expect(await changes(inState(state), first, second, "--merge-base")).toEqual(answers(modified("a.txt")))
  }
)

test.concurrent.fails.for<[State, object]>([
  [
    "an edit and an untracked file",
    answers(modified("a.txt"), added("b.txt"), deleted("c.txt"), modified("same.txt"))
  ],
  ["a committed change undone in the folder", answers(deleted("c.txt"))]
])(
  "GIT-LIST-001.8: with the current state option, the commit is compared with the current state: %s",
  async ([state, expected]) => {
    expect(await changes(inState(state), "main", "--uncommitted")).toEqual(expected)
  }
)

test.concurrent.fails.for<[State, object]>([
  ["an edit and an untracked file", answers(added("b.txt"), modified("same.txt"))],
  ["everything committed", answers()]
])(
  "GIT-LIST-001.9: the current state option alone compares the current commit with the current state: %s",
  async ([state, expected]) => {
    expect(await changes(inState(state), "--uncommitted")).toEqual(expected)
  }
)

test.concurrent.fails.for<[State, string, object]>([
  ["an edit and an untracked file", "main", answers(modified("a.txt"), added("b.txt"), modified("same.txt"))],
  ["a committed change undone in the folder", "main", answers()],
  ["a clone that lacks only what came before the branch point", "origin/main", answers(modified("a.txt"))]
])(
  "GIT-LIST-001.10: with both options, the branch point is compared with the current state: %s",
  async ([state, commit, expected]) => {
    expect(await changes(inState(state), commit, "--merge-base", "--uncommitted")).toEqual(expected)
  }
)

test.concurrent.fails.for<[State, string[], string]>([
  ["separate histories", ["separate"], "no-shared-history"],
  ["several branch points", ["main"], "several-branch-points"],
  ["several branch points", ["main", "topic"], "several-branch-points"],
  ["several branch points", ["main", "--uncommitted"], "several-branch-points"],
  ["a clone of the newest commits", ["origin/main"], "incomplete-history"],
  ["a clone that shows an older shared commit", ["origin/topic"], "incomplete-history"],
  ["a clone that shows an older shared commit", ["origin/topic", "origin/main"], "incomplete-history"],
  ["a clone that shows an older shared commit", ["origin/topic", "--uncommitted"], "incomplete-history"]
])(
  "GIT-LIST-001.11, GIT-ALL-003.2: without one certain branch point it fails and gives the cause: %s %j",
  async ([state, args, cause]) => {
    expect(await changes(inState(state), "--merge-base", ...args)).toEqual(fails(cause))
  }
)

test.concurrent.fails(
  "GIT-LIST-001.12, GIT-ALL-003.2: when a clone lacks the base of the current commit it fails and gives the cause",
  async () => {
    expect(await changes(inState("a clone of the newest commits"))).toEqual(fails("incomplete-history"))
  }
)

test.concurrent.fails.for([
  [["main", "topic", "split"]],
  [["main", "topic", "--uncommitted"]],
  [["main", "topic", "--merge-base", "--uncommitted"]],
  [["--merge-base"]],
  [["--merge-base", "--uncommitted"]]
])("GIT-LIST-001.13, GIT-ALL-003.2: arguments in conflict fail, and the cause says so: %j", async ([args = []]) => {
  expect(await changes(inState("everything committed"), ...args)).toEqual(fails("conflicting-arguments"))
})

test.concurrent.fails.for([
  "a branch",
  "a branch named like a file",
  "a full ID",
  "a short ID",
  "a tag",
  "a tag with a message",
  "a name relative to a branch"
])("GIT-LIST-001.14: every name of a commit has the same answer: %s", async (kind) => {
  const outcome = await changes(inState("another commit checked out"), namesOfMain.get(kind) ?? "")
  expect(outcome).toEqual(answers(deleted("c.txt")))
})

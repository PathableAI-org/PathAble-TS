# Agent instructions for `@pathableai/git`

These rules add to [the package rules](../../.agents/package-rules.md).

## Scope

- [ROADMAP.md](ROADMAP.md) lists the planned features. Tick an item in the pull request that completes it, and update the
  status in [README.md](README.md) when the first version is released.
- [What it leaves out](README.md#what-it-leaves-out) is the package's boundary. Stop and ask before you add anything on
  that list.

## Hard cases

Each requirement answers the ones that apply to it, as [Edge cases](../../.agents/planning.md#edge-cases) says.

- **Names:** a path with spaces, quotes, a line break or non-ASCII characters, or one that is not valid text.
- **Kinds of entry:** a link, a nested repository, a file that became a link or a folder, and a file whose only change is
  its permission to run.
- **Checkout state:** a change staged and then undone, a file removed from the index and still in the folder, a file that
  was never tracked, an unfinished merge, and unsaved edits inside a nested repository.
- **History:** no commit yet, the first commit, a partial clone, branches with no shared history, and branches with more
  than one branch point.
- **Surroundings:** a program running inside a Git hook, a person's own Git settings, a missing `git`, a folder that is
  not a repository, and a time-out.

## Running Git

- Run the installed `git` as a process, through the `ChildProcessSpawner` that the caller provides. Add no native binding
  and no other Git implementation.
- Pass arguments as a list, never through a shell. Refuse a revision that starts with `-`, and put paths after `--`.
- When the caller names a folder, remove the inherited variables that tell Git where the repository or a part of it is:
  `GIT_DIR`, `GIT_COMMON_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`,
  `GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_SHALLOW_FILE` and `GIT_GRAFT_FILE`. Leave every other variable. When the
  caller names no folder, remove none.
- Never prompt, and never take an optional lock for a read (`--no-optional-locks`).

## The executable

- The `#runtime` entry under `imports` in `package.json` picks `src/runtime-<name>.ts`. Code for one runtime goes there
  and nowhere else.
- Give the package no dependency that ships, and no peer but `effect`. Effect's platform packages are development
  dependencies, not peers as the package rules say, and `scripts/bundle-runtimes.ts` puts their code, with the licences,
  in `dist/`. Installed beside the application, they break GIT-CLI-001: the Node.js one needs version 5 or later of the
  `redis` npm package, so the command crashes in a pnpm application that uses version 4, and the Deno one needs JSR
  packages, which npm does not install without extra settings.
- `effect/cli` is marked unstable and may break in a minor version of Effect, so the peer range allows patches only. The
  bundled code is built for the platform packages' own version: when they move, raise the lowest `effect` in the peer
  range to the same version.
- Send nothing about a failure to standard output. `src/internal/cli/` changes the places where Effect does.
- A command gives its answer with `Console.log`, and `main` writes it to standard output. A command never writes there
  itself.
- `src/internal/cli/` holds the `effect/cli` wiring, and a command's handler only translates its arguments. `src/cli.ts`
  stays thin: it passes the runtime and the version to `main`.
- `src/internal/` is for the code of the executable only. The `Git` service, its settings and everything else that a program
  may import go elsewhere in `src/`, as the next section says.

## Where code and tests go

- `src/git.ts` holds what a caller of the `Git` service relies on: the signature and documentation of each method, and the
  layer. How a method works goes in `src/git/`, in a file named for its subject. Small methods that share parsing share a
  file.
- The name of a test file starts with the name of the source file it covers, in the same folder under `tests/`. When one
  file would hold too much, add a word for the subject, as in `tests/git/run.failures.test.ts`.

## Reading its output

- Prefer the commands and formats Git documents as stable for scripts. Ask for NUL-separated output (`-z`) wherever a
  command offers it, and never split file names on lines.
- Set every option by which a person's Git configuration could change how Git compares or shows things, such as rename
  detection. Leave the settings that say what the person's files are, such as ignore lists.
  [GIT-ALL-004](requirements/GIT-ALL-004.md) tells the two apart.
- A file that is absent at a commit is an answer, not an error. Never turn any other failure into "absent".

## Tests

These add to [Tests](../../.agents/planning.md#tests) in the planning file.

- Test each criterion through the exports, or for the executable also in memory through its `main`, against a real
  temporary repository and the `git` on `PATH`. Never test a parser against output typed in by hand.
- The tests of the settings, in `src/settings.ts`, need neither a repository nor `git`, because they show only how settings
  are combined. That a command or a method uses them is for its own tests to show. Until the package exports the
  settings, their tests import that file.
  <<<<<<< HEAD
- What a repository command answers is tested in `tests/e2e/`, by the scenarios of one `.feature` file for each command.
  Each scenario creates its own repository and starts the built executable as its own process. `steps.ts` defines every
  step once. Combine the steps there before you add one, and keep each `Given` to one action, so that the scenario shows
  the whole state. As the package gains functions that can create a repository or check its state, use them in the steps
  in place of `git`. Never use the function under test to create or check the repository
  of its own test, because one fault could then be wrong in both places and pass.
- Every method of the service but `run` is built on `run`: `src/git/changes.ts` exports `makeChanges(run)`. Test what a
  method answers against a real repository. Use `testRun`, in `tests/git/test-run.ts`, for what real Git cannot easily
  show: a call that fails, and a rule for every command, such as that a caller's text is never read as an option. State
  that rule, and never compare the whole list of commands. =======
- What the executable answers is tested in `tests/e2e/`, by the scenarios of one `.feature` file for each command, and of
  `failures.feature` for what goes wrong whatever the command. The files named `*-steps.ts` define every step once.
  Combine the steps there before you add one, and keep each `Given` to one action, so that the scenario shows the whole
  state.
- Every scenario runs the packed package, installed in an application, so no scenario is about the installation alone.
  The scenarios of the version command show every way of starting the executable, on every runtime. A new command does
  not repeat that. The scenarios of one file share an installation for each package manager and version, because
  installing is slow, so no step may change what another scenario reads there.
- Each scenario of a repository command creates its own repository. As the package gains functions that can create a
  repository or check its state, use them in the steps in place of `git`. Never use the function under test to create or
  check the repository of its own test, because one fault could then be wrong in both places and pass.

>>>>>>> origin/main

- Generate the repository, and work out the expected answer from what was generated, never by asking `git`. Where Git's
  own algorithm decides the answer, such as for renames, added lines and merges, build cases that have only one right
  answer.
- Generate file names with spaces, quotes, line breaks and non-ASCII characters.
- Give `git` an empty home folder, then settings that would change its output if the package trusted them. Never let a
  test read a person's own settings.
- Produce the failures of `run` and of the executable for real: a `PATH` without `git` for a missing one, or with
  a script named `git` that sleeps for a time-out.
- Run on two versions: the oldest that the package supports, which is 2.39.5, and the current one. Raise the oldest when
  the Linux distribution that ships it, Debian 12, reaches its end of life.
- Never run a test against the checkout that holds this package.

# @pathableai/git

Ask questions about a Git repository, from an [Effect](https://effect.website) v4 program or from the command line: which
files changed, what a file held at a commit, and what state the checkout is in.

**Status:** early. The package has only the executable, `pathable-git`, which answers no question about a repository yet.
`pathable-git version` and `pathable-git --version` print its version.
[How it works](#how-it-works) describes the first full release, and [ROADMAP.md](ROADMAP.md) lists what it will do.

## Who it is for

Authors of programs that act on the state of a repository, such as checks that run only for the files a branch changed,
Git hooks, code generators and release tools. An executable serves shell scripts, `package.json` scripts and people at a
terminal, who need an answer without writing a program.

## Run the command

Add the package to an application with `pnpm add --save-dev @pathableai/git` or `npm install --save-dev @pathableai/git`.
In an entry under `scripts` in the application's `package.json`, use the command for your runtime as it is. To run it
directly, start it through your package manager:

| Runtime | Command                                        | With pnpm             | With npm             |
| ------- | ---------------------------------------------- | --------------------- | -------------------- |
| Node.js | `pathable-git`                                 | `pnpm exec <command>` | `npx -c '<command>'` |
| Bun     | `bun --bun pathable-git`                       | `pnpm exec <command>` | `npx -c '<command>'` |
| Deno    | `deno run -A npm:@pathableai/git/pathable-git` | `pnpm exec <command>` | `npx -c '<command>'` |

- `pathable-git version`, like `pathable-git --version`, prints the installed version and the runtime it ran on.
- Without `--bun`, Bun starts the command on Node.js.
- `-A` gives the command every Deno permission.
- With npm, the quotes and `-c` matter: `npx bun …` downloads Bun instead of using yours.
- The command ends with a non-zero exit status when it cannot answer or cannot write its whole answer, and writes the reason to standard error.

## How it works

- **It runs the installed `git`.** Answers match what you see in your terminal, and there is no native module to build.
- **Answers are typed.** You get changes, files and commits as data, not text to parse.
- **Failures are typed.** An unknown commit, a folder that is not a repository, a time-out and a missing `git` are
  separate errors that you can handle one by one.
- **The executable installs with the package.** Add the package to an application with pnpm or npm, then run it from a
  script, or with `pnpm exec` or `npx`, on Node.js, Bun or Deno. With `npm run` and `npm exec`, put `--` before the
  options meant for the executable.
- **It starts where you are.** A command reports on the repository of the current folder, unless you name another. A folder
  you name wins over the variables that Git sets inside a hook.
- **You choose the `git`.** Name another program, or one with arguments such as a `git` inside a container, when the one
  on your path is not the one you want.
- **Your tests need no repository.** A test layer answers in place of `git`, and a temporary repository is there for
  tests that want the real thing.

## What it leaves out

- Fetching, pushing, committing and managing branches or stashes.
- The APIs of hosting services such as GitHub.
- Deciding what a change means. Your program matches paths and chooses what to run.

## License

[Unlicense](../../LICENSE): public domain dedication.

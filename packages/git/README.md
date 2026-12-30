# @pathableai/git

Ask questions about a Git repository, from an [Effect](https://effect.website) v4 program or from the command line: which
files changed, what a file held at a commit, and what state the checkout is in.

**Status:** planned. Nothing is published yet. [ROADMAP.md](ROADMAP.md) lists what the package will do.

## Who it is for

Authors of programs that act on the state of a repository, such as checks that run only for the files a branch changed,
Git hooks, code generators and release tools. An executable serves shell scripts, `package.json` scripts and people at a
terminal, who need an answer without writing a program.

## How it works

- **It runs the installed `git`.** Answers match what you see in your terminal, and there is no native module to build.
- **Answers are typed.** You get changes, files and commits as data, not text to parse.
- **Failures are typed.** An unknown commit, a folder that is not a repository, a time-out and a missing `git` are
  separate errors that you can handle one by one.
- **The executable installs with the package.** Add the package to an application with pnpm or npm, then run it from a
  script, or with `pnpm exec` or `npx`, on Node.js, Bun or Deno. With `npm run` and `npm exec`, put `--` before the
  options meant for the executable. To use Deno with npm, first tell npm where the JSR registry is.
- **You name the folder.** It alone decides which repository is read, even inside a Git hook.
- **Your tests need no repository.** A test layer answers in place of `git`, and a temporary repository is there for
  tests that want the real thing.

## What it leaves out

- Fetching, pushing, committing and managing branches or stashes.
- The APIs of hosting services such as GitHub.
- Deciding what a change means. Your program matches paths and chooses what to run.

## License

[Unlicense](../../LICENSE): public domain dedication.

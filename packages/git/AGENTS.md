# Agent instructions for `@pathableai/git`

These rules add to [the package rules](../../.agents/package-rules.md).

## Scope

- [ROADMAP.md](ROADMAP.md) lists the planned features. Tick an item in the pull request that completes it, and update the
  status in [README.md](README.md) when the first version is released.
- [What it leaves out](README.md#what-it-leaves-out) is the package's boundary. Stop and ask before you add anything on
  that list.

## Running Git

- Run the installed `git` as a process, through the `ChildProcessSpawner` that the caller provides. Add no native binding
  and no other Git implementation.
- Pass arguments as a list, never through a shell. Refuse a revision that starts with `-`, and put paths after `--`.
- The folder the caller names decides the repository. Remove the inherited variables that select another one, which
  `git rev-parse --local-env-vars` lists.
- Never prompt, and never take an optional lock for a read (`--no-optional-locks`).

## Reading its output

- Prefer the commands and formats Git documents as stable for scripts. Ask for NUL-separated output (`-z`) wherever a
  command offers it, and never split file names on lines.
- Set every option that a person's Git configuration could change, such as rename detection, so the same repository gives
  the same answer on every machine.
- A file that is absent at a commit is an answer, not an error. Never turn any other failure into "absent".

## Tests

- Test parsing and commands against a real temporary repository. Cover file names with spaces, quotes, newlines and
  non-ASCII characters.
- Never run a test against the checkout that holds this package.

---
"@pathableai/git": minor
---

Adds the `Git` service, whose `run` method runs any Git command from an Effect program.

- `run` returns the output as bytes and as text, the standard error and the exit code. It takes the standard input and the
  exit codes that count as success.
- `Git.layer` sets the folder, the Git program, a time limit and environment variables for the whole program, and
  `withSettings` overrides them for one effect.
- Every failure is a `GitError`, whose `reason` is `RepositoryNotFound`, `GitNotStarted`, `GitTimedOut` or `GitFailed`.

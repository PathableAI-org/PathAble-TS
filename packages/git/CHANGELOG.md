# @pathableai/git

## 0.1.0

### Minor Changes

- [#38](https://github.com/PathableAI-org/PathAble-TS/pull/38) [`f4b4668`](https://github.com/PathableAI-org/PathAble-TS/commit/f4b466869d3121a49083797eaaf398c17538ebd6) - Adds the `Git` service, whose `run` method runs any Git command from an Effect program.
  
  - `run` returns the output as bytes and as text, the standard error and the exit code. It takes the standard input and the
    exit codes that count as success.
  - `Git.layer` sets the folder, the Git program, a time limit and environment variables for the whole program, and
    `withSettings` overrides them for one effect.
  - Every failure is a `GitError`, whose `reason` is `RepositoryNotFound`, `GitNotStarted`, `GitTimedOut` or `GitFailed`.

- [#27](https://github.com/PathableAI-org/PathAble-TS/pull/27) [`83e3095`](https://github.com/PathableAI-org/PathAble-TS/commit/83e3095d2ebed5487dbcd6452b5d0a99916c6d52) - **Breaking change**: Removes the greeting and the `--log-level` option of `pathable-git`, which now fails when given no
  command.
  
  - A refused request writes an `error:` line and a `hint:` line to standard error, instead of the help page.
  
  **Migration**:
  
  - Do not run `pathable-git` without a command for its greeting. To print the version, use `pathable-git --version`.
  - Remove `--log-level` and its value.
  - To read the help of a command, run it with `--help`.

- [#27](https://github.com/PathableAI-org/PathAble-TS/pull/27) [`83e3095`](https://github.com/PathableAI-org/PathAble-TS/commit/83e3095d2ebed5487dbcd6452b5d0a99916c6d52) - Adds the `version` command to `pathable-git`, which prints the installed version and the runtime, as `--version` does.

### Patch Changes

- [#25](https://github.com/PathableAI-org/PathAble-TS/pull/25) [`f4c15f2`](https://github.com/PathableAI-org/PathAble-TS/commit/f4c15f22493e9d4b791459968b6b995ddd4d2b76) - The `README.md` now says that a command will report on the repository of the current folder unless you name another, and that you will be able to choose the `git` it runs, instead of saying that you always name the folder.

- [#28](https://github.com/PathableAI-org/PathAble-TS/pull/28) [`9ead3be`](https://github.com/PathableAI-org/PathAble-TS/commit/9ead3be9967caf5a1faab6da17520d6e73087c99) - `pathable-git` now ends with exit status 1 and an `error:` line when it cannot write its whole answer to standard output,
  such as to a full disk, instead of succeeding on Node.js and Bun.

## 0.0.1

### Patch Changes

- [#21](https://github.com/PathableAI-org/PathAble-TS/pull/21) [`e9bf33f`](https://github.com/PathableAI-org/PathAble-TS/commit/e9bf33fcba5ffe0dd159d67430ea2a6414f86647) - The README's status now describes the package without naming a version, instead of describing only 0.0.0.

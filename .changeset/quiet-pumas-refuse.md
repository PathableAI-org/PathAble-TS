---
"@pathableai/git": minor
---

**Breaking change**: Removes the greeting and the `--log-level` option of `pathable-git`, which now fails when given no
command.

- A refused request writes an `error:` line and a `hint:` line to standard error, instead of the help page.

**Migration**:

- Do not run `pathable-git` without a command for its greeting. To print the version, use `pathable-git --version`.
- Remove `--log-level` and its value.
- To read the help of a command, run it with `--help`.

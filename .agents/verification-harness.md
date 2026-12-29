# Verification harness

What counts as evidence for a claim here, and how to observe it.

## Evidence channels

| Channel    | What it shows                                                                             | How to observe it                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `test`     | A package's behaviour through its public exports                                          | `pnpm test packages/<name>`                                                                                       |
| `package`  | What a consumer gets: entry points, types, declared dependencies, installation and import | `pnpm build`, then `pnpm check:packages`                                                                          |
| `consumer` | That a program outside the repository can use a new or changed export                     | A short program in a scratch directory that installs the packed tarball (`pnpm pack`) and prints what it observes |
| `check`    | That a lint, type or tooling rule accepts and refuses the right code                      | The command at the head, once on clean code and once with a planted mistake in a scratch worktree                 |
| `ci`       | That a workflow behaves on GitHub                                                         | The run on the pull request's head SHA, with its URL and job results                                              |

- A claim about behaviour needs `test` or `consumer`. Reading the code, a passing build or a passing type check does not
  show it.
- Packages here run on synthetic data and local services only. Never use a credential, a deployed system or real
  personal data to show a claim.

## Claims of a requirement and claims of a task

A package keeps requirements and no spec, so a requirement's acceptance criteria are the accepted claims that the shared
skills speak of. A numbered claim of a task is not one, unless it quotes a criterion with its ID.

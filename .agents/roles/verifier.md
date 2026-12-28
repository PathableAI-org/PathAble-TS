# Verifier: PathAble-TS rules

These rules add to the `role-common` and `role-verifier` skills of the `pathable-engineering` plugin. Where they seem to
loosen a core rule, the core rule wins.

- Use only the channels in `.agents/verification-harness.md#evidence-channels`.
- Work in a detached worktree of the head outside the repository. Run `pnpm install --frozen-lockfile` and `pnpm build`
  there first. Never build or install in the lead's working tree.
- For a new or breaking export, observe it through `consumer`, as a program outside this repository would use it.
- For a changed check, plant one mistake the check should refuse and one correct use it should accept.

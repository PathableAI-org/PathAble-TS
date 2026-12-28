# Scope reviewer: PathAble-TS rules

These rules add to the `role-common` and `role-scope-reviewer` skills of the `pathable-engineering` plugin. Where they
seem to loosen a core rule, the core rule wins.

- Read an issue with `gh api repos/PathableAI-org/PathAble-TS/issues/<n>`. A task file under `.git/orchestrate/` wins
  where they differ.
- A changeset, the package's `README.md` and the lockfile are in scope when the task's change needs them.
- A change to a package the task does not name is `out of scope`, unless that package uses a public export the task
  changes.
- Compare the recorded merge class with `.agents/git-workflow.md#merge-class`. Report a pull request recorded as routine
  that matches a rule there.
- Use IDs `SR-<n>`.

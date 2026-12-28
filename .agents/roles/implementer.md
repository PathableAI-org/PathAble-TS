# Implementer: PathAble-TS rules

These rules add to the `role-common` and `role-implementer` skills of the `pathable-engineering` plugin. Where they
seem to loosen a core rule, the core rule wins.

- Before you change anything under `packages/`, read `.agents/package-rules.md` and the package's own `AGENTS.md`, when
  it has one, and follow them.
- Change only the package the brief names. When the work needs a change in another package or in the root, report it
  under Conflicts.
- Update the package's `README.md` when its public contract changes, and write the changeset as
  `.agents/git-workflow.md#changesets` says. Both count as files the brief names.
- Never add a dependency the brief does not name.

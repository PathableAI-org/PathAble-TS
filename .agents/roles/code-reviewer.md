# Code reviewer: PathAble-TS rules

These rules add to the `role-common` and `role-code-reviewer` skills of the `pathable-engineering` plugin. Where they
seem to loosen a core rule, the core rule wins.

## What to read

Besides the diff, read `.agents/package-rules.md`, and the changed package's `README.md`, `src/index.ts` and
`package.json`, with its `AGENTS.md` when it has one and the requirements the task meets. When the diff touches
Effect code, load `effect:effect-lookup` and `effect:effect-v4` before you judge it, plus `effect:effect-schema` for
schemas and `effect:effect-testing` for tests.

## Extra categories

- `independence`: a package that imports another by path, reaches into its unexported files or uses one it does not
  declare; shared package code placed in the root; or one package described as part of another.
  How to look: read each changed import and dependency.
- `project-specific`: a PathAble product, repository, path, client or data shape inside a package.
  How to look: read each changed string, default and example, and ask whether a stranger's project could use it as is.
- `contract-break`: a removed, renamed or narrowed export, type, error tag, service key or peer range, or changed
  documented behaviour, without a breaking changeset; or behaviour that contradicts an accepted requirement.
  How to look: compare the exports at the base and the head, then find the packages here that use each changed one.
- `changeset`: a change to what a package ships with no changeset, the wrong bump, or a summary a consumer could not act
  on, by `.agents/git-workflow.md#changesets`.
- `library-runs-effect`: a package that runs an effect, reads the environment on import, or has another import side
  effect.
  How to look: search the changed source for `run` calls and module-level statements that do work.
- `suppression`: a suppression comment, or a loosened check, severity, threshold or ignore list.

`independence`, `project-specific`, `contract-break` and `suppression` findings are blocking.

## Findings

Use IDs `CR-<n>`.

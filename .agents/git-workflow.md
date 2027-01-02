# Git workflow for PathAble-TS

## Branches and commits

- Branch from the current `main`. Every change lands through a pull request, as one squash commit.
- Commit messages and pull request titles follow Conventional Commits, with the package's short name as the scope when
  the change is in one package: `feat(git): read a file at a revision`. A change to the root has no scope.
- Never force-push a branch with an open pull request, never rewrite `main` and never bypass the hooks.
- One pull request changes one package. It may also change a package that uses it, when the public contract change needs
  that.

## Merge class

Every pull request is **routine** or **needs a person**. When unsure, it needs a person. It needs a person when it:

- adds, removes or renames a package;
- makes a [breaking change](skills/changeset/SKILL.md#choosing-the-bump) to a package's
  [public contract](package-rules.md#public-contract);
- adds a runtime or peer dependency to a package, or changes the range of one;
- changes a check, a guardrail or automation: anything under `.github/`, `.husky/`, `.claude/`, `lint/` or `scripts/`,
  the oxlint, TypeScript, dprint, Fallow, Vitest, lint-staged, changesets, Renovate or pnpm workspace configuration, a
  root `package.json` script, or the rules in `AGENTS.md` or `.agents/`;
- changes the `version` of an existing package;
- adds, changes or retires a requirement, or changes a package's `GLOSSARY.md`, since merging it accepts it;
- accepts a gap in the tests of a requirement's acceptance criterion;
- adds a spec to a package.

A **release pull request** (`ci: version packages`) is a person's alone to merge. A person's request to wait, or a
`hold`
label, stops any pull request.

## Merge

`main` requires GitHub's merge queue. Once the pull request is ready and approved, enqueue it with exactly:

```sh
gh api -X PUT repos/PathableAI-org/PathAble-TS/pulls/<number>/merge-async -f merge_action=merge_queue
```

Never enable auto-merge.

## Changesets

A pull request that changes what a package ships carries a changeset in `.changeset/`. The [`changeset`
skill](skills/changeset/SKILL.md) owns the rules: when one is needed, the bump, what counts as breaking, and how to
write the summary. Load it to write or review one.

## Releases

- When changesets land on `main`, `.github/workflows/publish.yml` opens or updates the `ci: version packages` pull
  request. A person's merge of it approves the release: the workflow then publishes to npm without asking again. An
  agent never merges or enqueues it.
- The workflow publishes any version on `main` that npm lacks, so only that pull request changes a package's `version`.
  A new package starts at `0.0.0`, which the workflow does not publish.
- Each package releases on its own version. The pull request bumps only packages with a changeset, and packages here
  that depend on them.
- npm accepts a trusted publisher only for a package that already exists, so a person publishes a new package's `0.0.0`
  by hand once and then sets up trusted publishing. The root `README.md` has the steps. When a task adds a package, list
  this for the person in the pull request.
- Never run a publish command, and never store an npm token.

## Plugin pin

`.claude/settings.json` pins the `pathable` marketplace to the full SHA of one agent-plugins commit on its `main`. To
move it, in a task that asks for it: change the `ref`, read the new `orchestrate` skill's `profile.md` and the role
skills, and update `.agents/orchestration.yml` and the role addenda for every renamed, deprecated or newly required
key, field or reply line.

# Leading a task in PathAble-TS

These rules add to the `pathable-engineering:orchestrate` skill and the profile in `orchestration.yml`.

## Intake

1. A filed issue is confirmed scope. Read it with `gh api repos/PathableAI-org/PathAble-TS/issues/<n>`.
2. For prose, write the task with the headings Outcome, Package, Scope, Out of scope, Contract impact and Acceptance
   criteria, and get the person's confirmation. Keep it in `.git/orchestrate/<branch>.md` in the main clone, never
   committed.
3. Name the one package the task belongs to, or `root` for shared tooling. Read `package-rules.md` and that package's
   `README.md`, its `AGENTS.md` and `GLOSSARY.md` when it has them, and the requirements the task meets.
   Do not read other packages, except those that use a public export the task changes.
4. Record the task's `merge class` from [Merge class](git-workflow.md#merge-class). When it needs a person, number the
   claims, each with its expected observation and its channel from
   [the verification harness](verification-harness.md#evidence-channels).
5. A test of a package's public contract is durable: the package's consumers depend on it. Evidence for root tooling is
   one-off.

Pass the issue URL, or the task file's absolute path, as `task` to the roles that take one.

## Red on base

- New or changed package behaviour: copy the new tests into a scratch worktree of the base (`git worktree add
  --detach`), run `pnpm install --frozen-lockfile`, `pnpm build` and `pnpm test packages/<name>`, and expect the new
  tests to fail on their assertions or on the missing export.
- A changed check: plant the mistake the check should catch in a scratch worktree, and expect the check to fail.
- Anything else: record `red on base: not applicable: no behaviour test changed`.

## Stop points

Besides the skill's stop points, stop for the person when:

- the task needs a new package, or code that belongs in a different package, that it did not name;
- the task adds or changes behaviour that needs an accepted requirement by
  [the package rules](package-rules.md#requirements-and-specs), and none states it. The person settles it with
  `/requirements:write-requirement`, in its own pull request;
- the task changes what an API's tests already assert about its contract, and does not say so;
- a package would have to name a PathAble product, repository or client to do its job;
- a breaking change to one package breaks another package here in a way the task did not accept.

## After the merge

1. Remove any worktree you or your subagents left.
2. When the change carries a changeset, tell the person that it ships with the next `ci: version packages` pull
   request, which they merge.

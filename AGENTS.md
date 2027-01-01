# Agent instructions

This repository holds PathAble's independent [Effect](https://effect.website) v4 packages, published to npm as
`@pathableai/<name>`. They share tooling and nothing else: each folder in `packages/` is its own project, with its own
purpose, consumers, vocabulary, version and releases. A package may use another only through its public exports.

Read the owning file for the task in front of you, only when it is relevant. When you work in a package, read its
`README.md`, and its `AGENTS.md` when it has one, and leave the other packages alone.

| When you are…                                                        | Read                                                                       |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Changing, adding or reviewing a package                              | `.agents/package-rules.md`                                                 |
| Branching, writing a pull request, or merging                        | `.agents/git-workflow.md`                                                  |
| Writing or reviewing a changeset                                     | the `changeset` skill, in `.agents/skills/changeset/`                      |
| Writing, changing or retiring what a package's command promises      | `.agents/planning.md#requirements`, then `/requirements:write-requirement` |
| Planning a change by interview, or turning a plan into an issue      | `.agents/planning.md`, then `/pathable-engineering:to-epic`                |
| Leading a change through the `pathable-engineering:orchestrate` loop | `.agents/orchestration.yml` and `.agents/orchestrate.md`                   |
| Playing a core role in that loop                                     | your role's addendum under `.agents/roles/`                                |
| Verifying a claim, or choosing evidence for one                      | `.agents/verification-harness.md`                                          |

`README.md` and each package's `README.md` are written for people. The root holds only shared tooling and rules, never
code that a package ships.

## No check suppressions

`pnpm lint` and the pre-commit hook run `scripts/check-suppressions.ts`, which refuses every `oxlint-disable`,
`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `fallow-ignore` and `@effect-diagnostics` comment in
tracked source. No tool refuses the rest, so never lower or remove a rule, severity, threshold or included path in the
oxlint, Effect, TypeScript, dprint, Fallow, lint-staged, Husky or CI configuration to get a passing run, and write no
`@public` JSDoc tag, which hides an unused export from Fallow. Fix the cause instead. Only a person may disable a check:
when you believe one is wrong, stop and ask.

## Before committing

Run `pnpm check:task`. It builds every package, because lint and type checks read the built declarations of a package
that another uses, and then runs every check that CI runs, except the tests on Node.js 24 and on the oldest Git, and the
scenarios on other runtimes and with npm (`pnpm test:e2e --runtime all --manager all`). Never bypass the pre-commit hook.
A change to what a package ships also needs a changeset.

A change that adds or updates a package's tests, in `packages/<name>/tests/`, is reviewed by both
`requirements:test-reviewer` and `requirements:claim-breaker` before its pull request is ready for review or merge, a
pull request with only tests included. The orchestrate loop starts them from its profile. Outside the loop, start them
yourself, as the `running-reviewers.md` reference of the `requirements:reviewer-request` skill says, and put what they
found in the pull request.

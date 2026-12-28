# Agent instructions

This repository holds PathAble's independent [Effect](https://effect.website) v4 packages. Read
[README.md](README.md) for the layout, the commands and how to add a package.

## Packages are separate projects

- Each folder in `packages/` is its own project, with its own purpose, consumers, vocabulary, version and changelog.
  Never describe the packages as parts of one product.
- A package may use another only through that package's public exports, as a declared `workspace:^` dependency.
- Keep a change to one package unless the task names more.
- The root holds only shared tooling and rules. It never holds code that a package ships.

## No check suppressions

`pnpm lint` and the pre-commit hook run `scripts/check-suppressions.ts`, which refuses every `oxlint-disable`,
`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `fallow-ignore` and `@effect-diagnostics` comment in
tracked source. No tool refuses the rest, so never lower or remove a rule, severity, threshold or included path in the
oxlint, Effect, TypeScript, dprint, Fallow, lint-staged, Husky or CI configuration to get a passing run, and write no
`@public` JSDoc tag, which hides an unused export from Fallow. Fix the cause instead. Only a person may disable a check:
when you believe one is wrong, stop and ask.

## Before committing

Run `pnpm build` first, because lint and type checks read the built declarations of a package that another uses. Then
run `pnpm lint`, `pnpm typecheck`, `pnpm format:check` and `pnpm test`, and `pnpm check:packages` when a package's
source, dependencies or entry points changed. Never bypass the pre-commit hook.

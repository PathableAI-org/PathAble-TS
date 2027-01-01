# PathAble-TS

Public domain [Effect](https://effect.website) v4 packages that are useful across PathAble's projects, or to other
teams. The packages can use each other, but they are not parts of one product: each is its own project, with its own
purpose, version, changelog and releases.

## Packages

| Package                         | What it is for                                                 | Status |
| ------------------------------- | -------------------------------------------------------------- | ------ |
| [`git`](packages/git/README.md) | Asking questions about a Git repository from an Effect program | Early  |

## Setup

You need Node.js at the version in [`.node-version`](.node-version) and [pnpm](https://pnpm.io) at the version in
`package.json`. Then run:

```sh
pnpm install
```

## Commands

Run these from the repository root. They cover the root tooling and every package.

| Command                           | What it does                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm build`                      | Compiles every package into its `dist/`                                                |
| `pnpm typecheck`                  | Type-checks with TypeScript 7                                                          |
| `pnpm lint`                       | Refuses check suppressions, then runs oxlint with type-aware and Effect rules          |
| `pnpm lint:fix`                   | The same, fixing what it can                                                           |
| `pnpm format:check`               | Checks formatting with dprint; `pnpm format:write` formats                             |
| `pnpm test`                       | Runs every package's tests; `pnpm test packages/<name>` runs one package's             |
| `pnpm test --changed origin/main` | Runs only the tests that your changes affect                                           |
| `pnpm test:e2e`                   | Runs the end-to-end scenarios in [an environment you choose](#end-to-end-scenarios)    |
| `pnpm check:unused`               | Reports unused code and dependencies with Fallow                                       |
| `pnpm check:health`               | Reports functions over the complexity limits with Fallow                               |
| `pnpm check:changes`              | Audits the changes on your branch with Fallow                                          |
| `pnpm check:packages`             | Packs each public package, checks it, then installs and imports it in an empty project |
| `pnpm check:task`                 | Builds, then runs every check above at once                                            |
| `pnpm changeset`                  | Records a change to a published package for its next release                           |

Run `pnpm build` before `pnpm lint` and `pnpm typecheck` when a package uses another package, because they read its
built declarations. The pre-commit hook formats and lints staged files and runs `pnpm check:changes`.

CI runs the same checks on every pull request. It also runs the tests on Node.js 24 and on the oldest Git that a package
supports, and the end-to-end scenarios on every combination of runtime and package manager. `CI result` passes only when
all of them pass.

### End-to-end scenarios

The end-to-end scenarios install a package and run its executable. Each option of `pnpm test:e2e` is optional:

| Option             | Values                                 | Left out          |
| ------------------ | -------------------------------------- | ----------------- |
| `--runtime <name>` | `node`, `bun`, `deno` or `all`         | `node`            |
| `--manager <name>` | `pnpm`, `npm` or `all`                 | `pnpm`            |
| `--git <path>`     | A `git` executable, or a wrapper of it | The one on `PATH` |

Every other argument goes to Vitest, such as part of a file name or `-t "<title>"`:

```sh
pnpm test:e2e --runtime bun --manager npm --git /opt/git-2.39.5/bin/git
pnpm test:e2e --runtime all --manager all version
```

## Adding a package

[The package rules](.agents/package-rules.md#a-new-package) list the files a package needs, and say what belongs here. In
short, a package is useful to a second project as it is, ships ES modules only, and has `effect` as a peer dependency.

## Releasing

Changesets that land on `main` make the release workflow open or update a `ci: version packages` pull request. Merging
it approves the release: the workflow then publishes to npm. Each package is published at its own version, and gets its
own tag and GitHub release.

A new package needs one manual step from an npm maintainer of `@pathableai` before its first release, because npm sets up
[trusted publishing](https://docs.npmjs.com/trusted-publishers) only for a package that exists. From the root, with the
package at version `0.0.0`:

```sh
pnpm install && pnpm build
pnpm --filter @pathableai/<name> publish --access public
npm trust github @pathableai/<name> --file publish.yml --repo PathableAI-org/PathAble-TS --env npm --allow-publish
```

Then release within two days: npm drops a trusted publisher that has not published by then.

## Working with agents

Claude Code sessions load [`AGENTS.md`](AGENTS.md) and [`.claude/settings.json`](.claude/settings.json), which enables
the `pathable-engineering`, `pathable-context`, `requirements` and `effect` plugins from PathAble's
[agent-plugins](https://github.com/PathableAI-org/agent-plugins) marketplace at one pinned commit. A change usually goes
through these steps:

1. `/requirements:write-requirement` settles with you what the package's command promises, and opens a pull request
   with one short file for each requirement. Skip it when the promises stay the same, or when the package has no
   command.
2. `/pathable-engineering:grill-me` settles the plan with you.
3. `/pathable-engineering:to-epic` files it as an issue.
4. `/pathable-engineering:orchestrate <issue URL>` builds, checks and reviews it, and opens one pull request.

Agents merge routine pull requests themselves once the checks and reviews are clean. A person approves
requirements, new packages, breaking changes, runtime dependencies, and changes to checks or guardrails, and merges
every release. [The merge rules](.agents/git-workflow.md#merge-class) have the full list.

## License

[Unlicense](LICENSE): public domain dedication.

# Planning

The planning file the `pathable-engineering` planning skills read. The skills hold the method; this file holds what is
specific to PathAble-TS. Links are relative to `.agents/`.

## Plans

### Delivery

A delivery is a change to one package, or to the root tooling.

1. **Outcome**, **package** and **consumer**: what a program that uses the package can do once it is released, and which
   project or team needs it first.
2. **Requirements**: the accepted requirements the change meets, by ID. Behaviour of an executable that no
   requirement states is parked for `/requirements:write-requirement`.
3. **Fit**: whether it belongs in that package, in another, in a new one or in the consumer's own repository. Read
   [Each package is its own project](package-rules.md#each-package-is-its-own-project).
4. **Contract**: the exports, types, errors, services and layers a consumer sees, any rule that only the API's tests will
   state, and whether the change is breaking. Read [Public contract](package-rules.md#public-contract) and the package's
   current exports first.
5. **Out of scope** and **dependencies**, including every new runtime or peer dependency. Look for a maintained library,
   or a module in Effect itself, before planning new code.
6. **Merge class** and **release**: from [git-workflow.md](git-workflow.md#merge-class), with the changeset bump.
7. **Verification**: the [evidence channel](verification-harness.md#evidence-channels) that shows each criterion.

### Milestone

A milestone belongs to one package. A plan that spans packages is one milestone for each, with the dependency between
them stated.

## After grilling

- Requirement: run `/requirements:write-requirement`.
- Delivery: run `/pathable-engineering:to-epic`, then `/pathable-engineering:orchestrate <issue URL>`.

## Vocabulary

- Each package's `README.md`, exported names and `GLOSSARY.md` own that package's terms. There is no shared glossary,
  and a term settled for one package says nothing about another.
- Effect's own terms (effect, layer, service, schema, scope) keep Effect's meaning.
- Example: "This package calls the parsed header `front matter`, but you seem to mean the whole document."

## Edge cases

Go through the `## Hard cases` list in the package's `AGENTS.md`, and add each new hard case the interview turns up. A
requirement answers each case that applies to it in one of these ways:

- an acceptance criterion covers it;
- the condition of a criterion, or the definition of a term that the criteria use, leaves it out;
- the person decides it. Never settle one by what the code or an underlying tool happens to do, and never leave one to a
  spec, since no package keeps one.

## Requirements

A package with an executable keeps requirements, for the executable only, and no package keeps a spec.

- **Root:** `packages/<name>/requirements/`, with one file for each requirement and no subfolders. Search only the
  package's own folder: a requirement never depends on another package's.
- **IDs:** `<PACKAGE>-<AREA>-<NNN>`, such as `GIT-LIST-001`. The first part is the package's folder name in capitals,
  without hyphens. The area is `ALL` for what holds for everything the package does, or one word for a feature. A
  criterion's ID adds a dot and a number, such as `GIT-LIST-001.2`.
- **Who relies on them:** the people and scripts that run the package's executable. Never name a project.
- **Terms:** a term that only one requirement uses goes in that requirement's Definitions. Any other goes in the package's
  `GLOSSARY.md`. Change that file through `/requirements:write-requirement`, also when no requirement changes.
- **Interface:** say in words what a caller asks and what it learns, failures included. Never name an export, a type or
  an error tag. Those are the interface, which the delivery settles, although a caller would have to be told before one
  changed.
- **Template:** the sections of `requirements:requirement-writing`, then an optional `## Examples` table that gives the
  right answer for named cases. An example states no obligation of its own: a criterion already decides its answer. That
  repetition is its purpose, so take no proposal to cut an example because a criterion states the same.

## Tests

The `requirements` plugin's `claim-coverage` and `claims-in-vitest` skills hold the rules for protecting a criterion.
This section holds what is specific to this repository.

- **Where tests live:** `packages/<name>/tests/`, in Vitest. Tests that install the packed package and run it from
  outside go in `packages/<name>/tests/e2e/`. They may be Gherkin scenarios, which Vitest runs through `quickpickle` as a
  project of its own in `vitest.config.ts`.
- **Environment of a scenario:** the run decides the runtime and the package manager, and the `git` on `PATH`, so a
  scenario names none of them. `pnpm test` uses Node.js and pnpm. `pnpm test:e2e` takes `--runtime`, `--manager` and
  `--git <path>`, and the first two also take `all`. CI runs every pair. The tag `@only-npm` or `@only-deno` skips a
  scenario elsewhere.
- **Affected tests:** on a pull request, CI runs every project whose name ends in ` scenarios`, and from the others only the
  tests that the change affects (`--changed`). Vitest finds those through imports, so a test that runs the built package
  goes in a project with such a name. The merge queue runs every test.
- **Citation:** the criterion's ID starts the test's title, such as `GIT-LIST-001.2: <the rule in words>`. It goes in a
  `describe` title only when every test inside would fail for that criterion. A scenario has the ID in a tag, such as
  `@GIT-LIST-001.2`, and `pnpm test -t GIT-LIST-001.2` finds both.
- **Pending:** a test that waits for its code is marked with Vitest's `.fails`, and a scenario with the tag `@fails`. The
  tag also accepts a step that breaks or does not exist, so the package's steps fail the run when a scenario never
  compares its outcome. A criterion whose code is not built and
  that has no test yet has a row under `## Pending` in `packages/<name>/tests/claims.md`.
- **Accepted gaps:** a row under `## Accepted gaps` in the same file. Only a person accepts one.
- **Generated inputs:** a criterion about a set of inputs gets a property test, with `it.prop` or `it.effect.prop` from
  `@effect/vitest`. Leave the seed random. When a failure is worth keeping, add its input as a named case.
- **Outside programs:** a package that runs a program it does not ship is tested with the real program, on the oldest
  version the package supports and the current one.
- **Static check:** none. Find citations and unprotected criteria by searching.

## Decisions

- What the users of a package's executable can rely on: a requirement of that package, through
  `/requirements:write-requirement`.
- What a program that calls a package can rely on, beyond those requirements: the tests of its API, changed through a task.
- The names, types and error tags of a package's exports: its code, JSDoc and `README.md`, changed through a task.
- A rule for one package's code: that package's `AGENTS.md`. A rule for every package:
  [package-rules.md](package-rules.md).
- Root tooling and process: the file under `.agents/` that owns it, changed through a task a person approves.
- A company-wide engineering practice: the `pathable-context` skill says where it goes.
- One change's choice: that change's issue.

## Glossary writes

propose

## Issues

- Labels: exactly one of `package:<name>` or `root`. Create the label when it does not exist.
- Risk tiers: none. Every issue records its merge class instead, as [Merge class](git-workflow.md#merge-class) says. Work
  that needs a person numbers its claims.
- Slice layers: the package's source, its tests, its `README.md` and its changeset. A consumer's adoption is a separate
  issue in the consumer's repository.
- Template additions:
  - Epic template: `## Package and contract` after `## Out of scope`, with the comment
    `<!-- The one package, or root. The requirements it meets, by ID. Each export added, changed or removed, whether that is breaking, the merge class and the changeset bump. -->`
  - Child issue template: `## Package and contract` after `## What to build`, with the same comment.

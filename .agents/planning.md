# Planning

The planning file the `pathable-engineering` planning skills read. The skills hold the method; this file holds what is
specific to PathAble-TS. Links are relative to `.agents/`.

## Plans

### Delivery

A delivery is a change to one package, or to the root tooling.

1. **Outcome**, **package** and **consumer**: what a program that uses the package can do once it is released, and which
   project or team needs it first.
2. **Fit**: whether it belongs in that package, in another, in a new one or in the consumer's own repository. Read
   [Each package is its own project](package-rules.md#each-package-is-its-own-project).
3. **Contract**: the exports, types, errors, services and layers a consumer sees, and whether the change is breaking.
   Read [Public contract](package-rules.md#public-contract) and the package's current exports first.
4. **Out of scope** and **dependencies**, including every new runtime or peer dependency. Look for a maintained library,
   or a module in Effect itself, before planning new code.
5. **Merge class** and **release**: from [git-workflow.md](git-workflow.md#merge-class), with the changeset bump.
6. **Verification**: the [evidence channel](verification-harness.md#evidence-channels) that shows each criterion.

### Milestone

A milestone belongs to one package. A plan that spans packages is one milestone for each, with the dependency between
them stated.

## After grilling

- Delivery: run `/pathable-engineering:to-epic`, then `/pathable-engineering:orchestrate <issue URL>`.

## Vocabulary

- Each package's `README.md`, exported names and `GLOSSARY.md` own that package's terms. There is no shared glossary,
  and a term settled for one package says nothing about another.
- Effect's own terms (effect, layer, service, schema, scope) keep Effect's meaning.
- Example: "This package calls the parsed header `front matter`, but you seem to mean the whole document."

## Decisions

- A package's behaviour or contract: that package's `README.md` and JSDoc, changed through a task.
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
    `<!-- The one package, or root. Each export added, changed or removed, whether that is breaking, the merge class and the changeset bump. -->`
  - Child issue template: `## Package and contract` after `## What to build`, with the same comment.

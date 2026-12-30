---
name: changeset
description: Write or review the changeset for a change to a package in packages/ - decide whether one is needed, choose the bump and write the consumer-facing summary. Use when a change touches anything a published package ships, or when reviewing a .changeset file.
---

# Changeset

A changeset records one consumer-visible change to one package and becomes that change's entry in the package's
`CHANGELOG.md`. This skill owns the rules for changesets: the steps come first, and the reference sections they apply
follow.

## Steps

1. **Inventory.** List every consumer-visible change in the diff against its base, one line each, per package. Read the
   built output and the package's `README.md`, not only the commit messages: a renamed export or a moved entry point is
   a change even when the commit calls it a refactor. Done when every changed path is either on the list or explained as
   something nothing installs.
2. **Decide whether one is needed**, by [When one is needed](#when-one-is-needed). If the list is empty, write no
   changeset and say why in the pull request's Release section.
3. **Classify.** Give each item one row of [the bump table](#choosing-the-bump), for the package's current version line
   (read its `package.json`). Ask, for each item: does code, a script or an import a consumer already has stop working,
   or change meaning? If yes, or if you cannot tell, it is breaking. Then group the items by package and by kind
   (addition, fix, documentation, breaking change): each group becomes one changeset with that group's bump. Done when
   every item has a row and a group.
4. **Write.** For each group, write the [headline](#the-headline) first, in the form for its kind, and check that it
   stands alone: a consumer who reads only that sentence knows which thing changed and whether they are affected. Then
   add only [body](#the-body) sentences that are a visible effect, a cause that changes what the consumer does, or an
   action. For a breaking group, the `**Migration**` paragraph covers every rename and removal from step 1, each with
   what to use instead.
5. **Supersede.** If any item removes, renames or reverses something, search the pending `.changeset/*.md` files for it
   by export, error tag, command, option and entry point, and fix each match as [Superseded
   changesets](#superseded-changesets) says. Done when no pending changeset describes something consumers of this
   release will not receive.
6. **Check.** Read each summary sentence by sentence against [Writing the summary](#writing-the-summary): one kind of
   change, the headline form, every body sentence an effect, cause or action, nothing from the excluded list, the
   breaking markers and the style rules. Rewrite each sentence that fails. Confirm each bump against [the bump
   table](#choosing-the-bump). Done when every sentence passes.

When reviewing someone else's changesets, run steps 1 to 6 against the diff and report each difference from the
changesets they wrote, quoting each sentence that fails a rule.

## When one is needed

A pull request needs a changeset when it changes anything a consumer installs:

- **Package code**: source, build output, entry points, executables, types or other runtime behaviour.
- **Contract fields in `package.json`**: `exports`, `imports`, `bin`, `engines`, dependencies and peer ranges.
- **Shipped documentation**: any file in the package tarball, such as the package's `README.md`.

It needs none for changes nothing installs: tests, requirements, glossaries, roadmaps, root tooling, CI and agent
guidance.

One pull request may carry several changesets. Each names one package: two packages that change take two changesets.

## The public contract

The bump is judged against what consumers can depend on: [the package's public
contract](../../package-rules.md#public-contract), plus, for a package with an executable, its command name, options,
exit statuses and any output its requirements promise.

Not part of the contract:

- **Unexported code.** A consumer cannot import it.
- **Wording of messages for people**, such as help text, unless a requirement promises it.

## Choosing the bump

Each changeset takes the bump of the changes it describes; Changesets releases each package at the highest bump among
its pending changesets.

| Change                                                                                                                                                                                                    | Below 1.0.0                              | From 1.0.0              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------- |
| **Breaking**: removes, renames or narrows an export, type, error tag, service key, command, option, entry point, peer range or supported engine, or changes what one means; existing code stops compiling | `minor`, marked breaking, with migration | `major`, with migration |
| **Addition**: a new export, option, command or entry point; existing code is unaffected                                                                                                                   | `minor`                                  | `minor`                 |
| **Deprecation** of anything public                                                                                                                                                                        | not used below 1.0.0                     | `minor`                 |
| **Fix**: brings behaviour into line with its requirement or documentation, and existing code keeps working                                                                                                | `patch`                                  | `patch`                 |
| **Documentation only**: shipped documentation clarifies existing behaviour                                                                                                                                | `patch`                                  | `patch`                 |

Below 1.0.0, never use `major`: Changesets would publish 1.0.0, and only a person decides to take a package there. Below
1.0.0, breaking changes remove things directly, with no deprecation release first.

When a fix changes behaviour consumers may rely on, it is breaking. When it is unclear whether a change is breaking,
treat it as breaking.

## Writing the summary

The summary is copied word for word into `CHANGELOG.md`, where it sits among many others. Write it for a consumer who is
scanning the release to decide whether an entry affects them and what to do, not for a reviewer of the pull request.

### One kind of change per changeset

Give each kind of change its own changeset: an addition, a fix and a breaking change to the same export are separate
entries, so a reader can find each one. A pull request that adds an option and fixes a default carries two changesets.

### The headline

The first sentence is the headline. On its own it must tell a consumer which thing changed and whether they are
affected. Use one of these forms:

- **A change to the contract** starts with the verb: _Adds_, _Removes_, _Renames_, or _Deprecates_ from 1.0.0, then the
  thing. "Adds the `readFile` export, which reads a file at a revision."
- **A fix or documentation change** starts with the thing and says what it does now and what it did before.
  "`changedFiles` now returns paths with non-ASCII characters as they are, instead of quoted."

Use the present tense and name the thing as consumers write it: the export, error tag, command, option or entry point,
in inline code.

### The body

Most summaries are the headline alone, or the headline and one or two sentences. When there is more to say, put each
further point on its own bullet after the headline, rather than in one long paragraph. Every sentence must be one of
these:

- **A visible effect**: what is returned, printed, raised or exited with differently, with concrete values.
- **The cause**, only when it changes what the consumer does.
- **An action** the consumer must or may take.

Everything else stays out of the summary:

- How the change was made: internal modules, refactors, or how the build bundles the code.
- The repository process: tests, requirements, issues, CI, follow-up work and other changesets. Name only what ships.
- Disclaimers the bump already makes. A `patch` or a plain `minor` already says nothing was renamed or removed; say what
  is unchanged only when a reader would otherwise expect it to change.

### Breaking changes

Below 1.0.0, a breaking summary starts with `**Breaking change**:` followed by the headline as a full sentence. A
`**Migration**` paragraph follows, with steps a consumer can follow mechanically: a find-and-replace list for renames,
the replacement for each removal, and before-and-after code when the code must change. Use a table when there are many
replacements.

```md
---
"@pathableai/<name>": minor
---

**Breaking change**: Renames the file-reading exports to say what they read.

**Migration**: replace in your code:

- `read` with `readFile`
- `readAll` with `readFiles`
```

## Superseded changesets

The next release's changelog is every pending changeset together. When a change removes, renames or reverses something,
fix the pending changesets that describe it in the same pull request:

- Delete a pending changeset whose change no longer reaches consumers, such as a fix to an export this release removes.
- Edit one that is now partly wrong, such as a change to an option this release renames, so it describes what consumers
  will receive.

A changeset may be edited or deleted until it is released. If a released changelog entry missed a breaking change,
correct that entry in the package's `CHANGELOG.md` rather than leaving the history wrong.

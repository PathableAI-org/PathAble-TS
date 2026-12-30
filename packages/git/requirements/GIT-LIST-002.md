---
id: GIT-LIST-002
dependencies:
  - GIT-ALL-004
  - GIT-CLI-002
  - GIT-LIST-001
---

# The list names every path that changed, and no other

## Description

When a caller's question about which paths changed is answered, the answer is a list of the paths whose entries differ
between the before side and the after side of [GIT-LIST-001](GIT-LIST-001.md). It names each such path once, and no
other path.

The kind of a change to a path must be considered to be the one of the following whose condition is true:

- an addition if only the after side has an entry there;
- a deletion if only the before side has an entry there;
- a change of type if the two entries are of different kinds;
- a modification if the two entries are of the same kind and differ in content or in permission to run.

When a file has moved, the answer treats its old path and its new path like any others: the old one is a deletion, and
the new one is an addition if the before side had nothing there.

**The current state.** The current state has an entry for a path if the repository's folder holds something there and
Git tracks the path or does not ignore it. The entry is the one that Git would store for what the folder holds. What is
staged makes no difference to it, apart from the following:

- staging an ignored file makes Git track that file;
- some file settings make Git take a part of the entry, such as the permission to run, from what is staged, or decide by
  what is staged how it converts line endings.

Three cases need care:

- A path must be considered set aside if any of the following is true:
  - Git was told to leave it out of the folder, as in a partial checkout, and the folder holds nothing there;
  - Git was told to assume that it is unchanged;
  - it is a nested repository whose folder is empty.

  The entry of a path that is set aside is the one that a commit of only what is staged would hold for it. It has none
  if that commit would hold none.
- The entry of a nested repository is the commit that it is at. Edits inside it that are not committed there make no
  difference.
- A folder that holds a repository without any commit has no entry, and neither has a path inside it.

**Plain text.** The plain text answer holds the paths, and not the kinds of change.

**JSON.** The JSON answer is an array, with one object for each path, which holds the path and its kind of change. An
empty list is an empty array.

A path in the answer is given from the root of the repository, with `/` between its parts, and spelled as the repository
stores it. The answer is sorted by path, in the order of the Unicode code points of its characters. When a path that the
answer would name is not valid UTF-8 text, the question is not answered.

This requirement does not promise to say which deletion and which addition belong to one move, or that a new file is a
copy of another.

## Rationale

A script that runs a check for the files that changed skips whatever the list leaves out, and nobody sees that it did. A
new file that nobody has staged, and the old path of a file that moved, are the two that such lists most often miss. A
path that did not change costs time, and people stop trusting a list that names it.

## Acceptance criteria

- **GIT-LIST-002.1:** When the question is answered, the answer names every path whose entries differ between the two
  sides, once.
- **GIT-LIST-002.2:** When the question is answered, the answer names no path whose entries are the same on both sides.
- **GIT-LIST-002.3:** When the question is answered in JSON, the answer is an array that holds, for each path, one
  object with the path and its kind of change.
- **GIT-LIST-002.4:** When the question is answered in plain text, each item of the list is a path, without its kind of
  change.
- **GIT-LIST-002.5:** When a file has moved between the two sides, to a path where the before side has no entry, the
  answer names its old path, as a deletion, and its new path, as an addition.
- **GIT-LIST-002.6:** When the after side is the current state, a file in the folder that Git neither tracks nor ignores
  has an entry, unless it is inside another repository.
- **GIT-LIST-002.7:** When the after side is the current state, what is staged makes no difference to the entry of a
  file that is neither ignored nor set aside, apart from what a file setting makes Git take from what is staged, or
  decide by it.
- **GIT-LIST-002.8:** When the after side is the current state, and a file setting makes Git take a part of an entry
  from what is staged, or decide it by what is staged, the entry is the one that Git would store with that staged. When
  nothing is staged for the path, it is the one that Git would store for a new file.
- **GIT-LIST-002.9:** When the after side is the current state, a path that is set aside has the entry that a commit of
  only what is staged would hold for it, and none if that commit would hold none.
- **GIT-LIST-002.10:** When the after side is the current state, an ignored file has an entry if Git tracks it, and none
  if Git does not.
- **GIT-LIST-002.11:** When the folder holds another repository without any commit, the answer names neither its folder
  nor a path inside it as a part of the current state.
- **GIT-LIST-002.12:** When a nested repository has changed, the answer names the path of its folder and none inside it,
  and edits inside it that are not committed there are no change.
- **GIT-LIST-002.13:** When the answer names a path, the path is given from the root of the repository, also when the
  folder of the question is one inside it, with `/` between its parts, and is spelled as the repository stores it.
- **GIT-LIST-002.14:** When the question is answered, the answer is sorted by path, in the order of the Unicode code
  points of its characters.
- **GIT-LIST-002.15:** When a path that the answer would name is not valid UTF-8 text, the question is not answered.

## Examples

| Before                           | After                                                                  | Right answer              |
| -------------------------------- | ---------------------------------------------------------------------- | ------------------------- |
| `a` holds "one"                  | `a` holds "two"                                                        | `a` modified              |
| `a` has no permission to run     | `a` has it, with the same content                                      | `a` modified              |
| `a` is a file                    | `a` is a link                                                          | `a` changed type          |
| `a` is a file                    | `a/b` is a file                                                        | `a` deleted, `a/b` added  |
| `a` is a file                    | `b` is a file with the same content, and `a` is gone                   | `a` deleted, `b` added    |
| `a` holds "one", `b` holds "two" | `a` was moved over `b`                                                 | `a` deleted, `b` modified |
| `a` holds "one"                  | "two" was staged for `a`, and the folder holds "one" again             | an empty list             |
| `a` is a file                    | `a` is no longer tracked, and is in the folder, unchanged, not ignored | an empty list             |
| `a` is a file                    | `a` is no longer tracked, and is in the folder, ignored                | `a` deleted               |
| `a` holds "one"                  | a merge is unfinished, and `a` holds conflict markers                  | `a` modified              |
| `n` is a nested repository       | `n` is at another commit                                               | `n` modified              |
| `n` is a nested repository       | `n` is at the same commit, with edits inside                           | an empty list             |
| `a` holds "one"                  | `a` is outside a partial checkout, and the folder has no `a`           | an empty list             |
| `a` holds "one"                  | `a` is outside a partial checkout, and the folder has `a` with "two"   | `a` modified              |

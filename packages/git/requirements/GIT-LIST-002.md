---
id: GIT-LIST-002
dependencies:
  - GIT-ALL-004
  - GIT-CLI-002
  - GIT-LIST-001
---

# The changes command lists every path that differs, and no other

## Description

A path must be considered changed if its entries on the before side and the after side differ. A change to a path must
be considered exactly one of the following:

- added, if only the after side has an entry;
- deleted, if only the before side has an entry;
- changed in type, if the entries are of different kinds;
- modified, if the entries are of the same kind and differ in content or in permission to run.

A path must be considered part of the current state if both of the following are true:

- the repository's folder holds a file, a link or a nested repository at the path;
- Git tracks the path, or neither ignores it nor finds it inside another repository.

A path must be considered set aside if any of the following is true:

- Git was told to leave it out of the folder, in a partial checkout or for that path alone, and the folder holds nothing
  there;
- Git was told to assume that it is unchanged;
- it is a nested repository whose folder is empty.

This requirement does not promise to say which deleted path and which added path belong to one move, or that an added
file is a copy.

## Rationale

A script that checks the changed files skips whatever the list leaves out, and nobody notices. New files that are not
staged and the old paths of moved files are the ones such lists most often miss. A list that names unchanged paths
wastes time and loses trust.

## Acceptance criteria

The output:

- **GIT-LIST-002.1:** When the changes command succeeds, its output holds every changed path once, and no other path.
- **GIT-LIST-002.2:** When the output is plain text, each item is a path, without its kind of change.
- **GIT-LIST-002.3:** When the output is JSON, it is an array with one object for each changed path, which holds the
  path and its kind of change.
- **GIT-LIST-002.4:** When the output holds a path, the path starts at the root of the repository, has `/` between its
  parts and is spelled as the repository stores it.
- **GIT-LIST-002.5:** When the changes command succeeds, the output is sorted by path, in the order of Unicode code
  points.
- **GIT-LIST-002.6:** When a changed path is not valid UTF-8, the changes command fails.
- **GIT-LIST-002.7:** When a file has moved to a path that had no entry, the old path is deleted and the new path is
  added.

The current state, as the after side:

- **GIT-LIST-002.8:** When a path is part of the current state and is not set aside, it has the entry that Git would
  store for what the folder holds there.
- **GIT-LIST-002.9:** When a path is neither part of the current state nor set aside, it has no entry.
- **GIT-LIST-002.10:** When a change is staged for a file that is neither ignored nor set aside, the staged change makes
  no difference to its entry, unless a file setting makes Git use what is staged.
- **GIT-LIST-002.11:** When a file setting makes Git use what is staged for a part of an entry, such as the permission
  to run or line endings, the entry is the one that Git would store with that staged.
- **GIT-LIST-002.12:** When a path is set aside, it has the entry that a commit of only what is staged would hold, or
  none if that commit would hold none.
- **GIT-LIST-002.13:** When a nested repository that is not set aside is at another commit, the path of its folder is
  modified. Its uncommitted changes and the paths inside it are not in the output.
- **GIT-LIST-002.14:** When the folder holds another repository without a commit, its folder has no entry, and a path
  inside it has one only if Git tracks that path.

## Examples

| Before                           | After                                                                | Output                    |
| -------------------------------- | -------------------------------------------------------------------- | ------------------------- |
| `a` has no permission to run     | `a` has it, with the same content                                    | `a` modified              |
| `a` is a file                    | `a` is a link                                                        | `a` changed in type       |
| `a` is a file                    | `a/b` is a file                                                      | `a` deleted, `a/b` added  |
| `a` holds "one"                  | `b` holds "one", and `a` is gone                                     | `a` deleted, `b` added    |
| `a` holds "one", `b` holds "two" | `a` was moved over `b`                                               | `a` deleted, `b` modified |
| `a` holds "one"                  | "two" is staged for `a`, and the folder holds "one"                  | an empty list             |
| `a` is a file                    | `a` is no longer tracked, and is in the folder, not ignored          | an empty list             |
| `a` is a file                    | `a` is no longer tracked, and is in the folder, ignored              | `a` deleted               |
| `a` holds "one"                  | a merge is unfinished, and `a` holds conflict markers                | `a` modified              |
| `a` holds "one"                  | `a` is outside a partial checkout, and the folder has no `a`         | an empty list             |
| `a` holds "one"                  | `a` is outside a partial checkout, and the folder has `a` with "two" | `a` modified              |

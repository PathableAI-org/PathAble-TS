---
id: GIT-LIST-001
dependencies:
  - GIT-ALL-002
  - GIT-ALL-003
---

# A caller asks what changed, and names as few commits as the question needs

## Description

The caller is a person at a terminal, or a script that starts the executable. When the caller asks which paths changed,
the executable compares two sides, called before and after, and lists the paths that differ.
[GIT-LIST-002](GIT-LIST-002.md) says what the list holds. Each side is the entries of a commit, the current state, or
nothing, which has no entries.

The caller may name one commit or two. The caller may also give any of the following options:

- the split option, which asks only for what changed since two commits split;
- the current state option, which asks for the current state as the after side.

A repository must be considered to have uncommitted changes if a path differs between the current commit and the current
state. A new file that is not ignored is such a path.

**Without options.** The sides are these:

| The caller names | And                                       | Before                              | After              |
| ---------------- | ----------------------------------------- | ----------------------------------- | ------------------ |
| No commit        | the repository has uncommitted changes    | the current commit                  | the current state  |
| No commit        | the repository has no uncommitted changes | what the current commit was made on | the current commit |
| No commit        | the repository has no current commit yet  | nothing                             | the current state  |
| One commit       |                                           | that commit                         | the current commit |
| Two commits      |                                           | the first commit                    | the second commit  |

What a commit was made on must be considered to be:

- its parent, if it has one parent;
- its first parent, if it has several, so that a merge shows what it brought into the branch;
- nothing, if it has none.

When the before side would be what the current commit was made on, and the repository lacks that commit because its
history is incomplete, the question is not answered.

**With the split option.** The before side is the branch point of two commits: the before commit of the table, and the
commit named second or, when only one is named, the current commit. The after side is that of the table.

When the two commits have no branch point or have several, or when their branch point is uncertain, the question is not
answered.

**With the current state option.** The after side is the current state. When the caller names one commit, the before
side is that commit. When the caller names none, it is the current commit, also when there are no uncommitted changes.
The caller may give this option together with the split option.

A request must be considered contradictory if any of the following is true:

- it names more than two commits;
- it names two commits and gives the current state option;
- it names no commit and gives the split option.

When a request is contradictory, the executable refuses it, and tells the caller which parts do not go together.

This requirement promises nothing for a repository that has no folder of files, which Git calls a bare repository.

## Rationale

A person who types the question without more wants to see what they are working on or, when everything is committed,
what they just did. The same words in an automated build, where nothing is uncommitted, give what the newest commit
changed.

A plain comparison with a branch that has moved on also shows that branch's newer work, turned around: a file that was
added there looks deleted here. A caller that wants only what its own branch did asks for the changes since the split.
Git picks one when there are several branch points, and the list can then hold changes that the branch did not make. A
failure is better, because a wrong list looks like a right one. The same is true of a clone that lacks the parent of its
newest commit, where Git shows every file as added, and of one that lacks the commits around a branch point, where Git
may show an older one without a warning.

A caller that runs its checks before it commits needs the current state on the after side, also when it names a commit.

## Acceptance criteria

- **GIT-LIST-001.1:** When a caller names no commit and gives no option, and the repository has uncommitted changes, the
  answer compares the current commit with the current state.
- **GIT-LIST-001.2:** When a caller names no commit and gives no option, and the repository has no uncommitted changes,
  the answer compares what the current commit was made on with the current commit.
- **GIT-LIST-001.3:** When a caller names no commit and does not give the split option, and the repository has no
  current commit yet, the answer compares nothing with the current state.
- **GIT-LIST-001.4:** When a caller names one commit and gives no option, the answer compares that commit with the
  current commit.
- **GIT-LIST-001.5:** When a caller names two commits and gives no option, the answer compares the first with the
  second.
- **GIT-LIST-001.6:** When a caller names one commit and gives the split option, the answer compares the branch point of
  that commit and the current commit with the current commit, unless the caller also gives the current state option.
- **GIT-LIST-001.7:** When a caller names two commits and gives the split option, the answer compares their branch point
  with the second commit.
- **GIT-LIST-001.8:** When a caller names one commit and gives only the current state option, the answer compares that
  commit with the current state.
- **GIT-LIST-001.9:** When a caller names no commit and gives only the current state option, and the repository has a
  current commit, the answer compares the current commit with the current state, also when there are no uncommitted
  changes.
- **GIT-LIST-001.10:** When a caller names one commit and gives both options, the answer compares the branch point of
  that commit and the current commit with the current state.
- **GIT-LIST-001.11:** When a caller gives the split option and the two commits have no branch point or have several,
  the question is not answered.
- **GIT-LIST-001.12:** When a caller gives the split option and the branch point is uncertain, the question is not
  answered.
- **GIT-LIST-001.13:** When the answer would compare what the current commit was made on, and that is a commit that the
  repository lacks, the question is not answered.
- **GIT-LIST-001.14:** When two questions differ only in the name they use for a commit, they have the same answer.
- **GIT-LIST-001.15:** When a request is contradictory, it is refused, and the caller is told which parts do not go
  together.

## Examples

In each case but the last, the current branch split from `main`, then changed `a.txt`, and `main` has since added
`c.txt`.

| The caller names                       | And                                            | Right answer                      |
| -------------------------------------- | ---------------------------------------------- | --------------------------------- |
| Nothing                                | `b.txt` is new, and not staged                 | `b.txt` added                     |
| Nothing                                | everything is committed                        | what the newest commit changed    |
| Nothing                                | the newest commit is a merge of `main`         | `c.txt` added                     |
| Nothing, with the current state option | everything is committed                        | an empty list                     |
| `main`                                 | `b.txt` is new, and not staged                 | `a.txt` modified, `c.txt` deleted |
| `main`, with the split option          | `b.txt` is new, and not staged                 | `a.txt` modified                  |
| `main`, with both options              | `b.txt` is new, and not staged                 | `a.txt` modified, `b.txt` added   |
| Nothing                                | the clone holds only the newest commit         | none: the history is incomplete   |
| Nothing                                | the only commit of the repository is its first | every file in that commit, added  |

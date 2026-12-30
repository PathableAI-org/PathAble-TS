---
id: GIT-LIST-001
dependencies:
  - GIT-ALL-002
  - GIT-ALL-003
---

# The changes command compares two commits, or a commit with the current state

## Description

The changes command must compare a before side with an after side. Each side must be the entries of a commit, the
current state, or empty. [GIT-LIST-002](GIT-LIST-002.md) says what the output holds.

The changes command must accept the following arguments:

- up to two names of commits;
- the split option, which compares from the branch point;
- the current state option, which compares with the current state.

The arguments must be considered in conflict if any of the following is true:

- they name more than two commits;
- they name two commits and hold the current state option;
- they name no commit and hold the split option.

A repository must be considered to have uncommitted changes if the current state differs from the entries of the current
commit. The base of a commit must be considered to be the following:

- its first parent, if it has a parent;
- empty, if it has none.

This requirement promises nothing for a bare repository.

## Rationale

Without arguments, a person sees their uncommitted work or, when everything is committed, their last commit. The base of
a merge is its first parent, so that the output shows what the merge brought in.

A plain comparison with a branch that has moved on also shows that branch's newer work, in reverse. The split option
leaves it out. When there are several branch points, or history is missing, Git can pick a wrong one without a warning.
A failure is better than a wrong list that looks right.

## Acceptance criteria

Without an option:

- **GIT-LIST-001.1:** When the changes command runs without arguments and the repository has uncommitted changes, it
  compares the current commit with the current state.
- **GIT-LIST-001.2:** When the changes command runs without arguments and the repository has no uncommitted changes, it
  compares the base of the current commit with the current commit.
- **GIT-LIST-001.3:** When the changes command runs without a commit in a repository that has no current commit, with or
  without the current state option, it compares empty with the current state.
- **GIT-LIST-001.4:** When the changes command runs with one commit, it compares that commit with the current commit.
- **GIT-LIST-001.5:** When the changes command runs with two commits, it compares the first with the second.

With an option:

- **GIT-LIST-001.6:** When the changes command runs with only the split option and one commit, it compares the branch
  point of that commit and the current commit with the current commit.
- **GIT-LIST-001.7:** When the changes command runs with the split option and two commits, it compares their branch
  point with the second commit.
- **GIT-LIST-001.8:** When the changes command runs with only the current state option and one commit, it compares that
  commit with the current state.
- **GIT-LIST-001.9:** When the changes command runs with the current state option and no commit, in a repository that
  has a current commit, it compares the current commit with the current state, also when there are no uncommitted
  changes.
- **GIT-LIST-001.10:** When the changes command runs with both options and one commit, it compares the branch point of
  that commit and the current commit with the current state.

In every case:

- **GIT-LIST-001.11:** When the changes command needs a branch point, it fails if any of the following is true:
  - the two commits have none;
  - they have several;
  - it is uncertain.
- **GIT-LIST-001.12:** When the changes command needs the base of the current commit and an incomplete history lacks it,
  the command fails.
- **GIT-LIST-001.13:** When the arguments are in conflict, the changes command fails.
- **GIT-LIST-001.14:** When two runs differ only in the name they use for the same commit, they have the same output.

## Examples

In each case but the last, the current branch split from `main` and changed `a.txt`, and `main` has since added `c.txt`.

| Arguments                   | State                                                               | Output                            |
| --------------------------- | ------------------------------------------------------------------- | --------------------------------- |
| None                        | `b.txt` is new and not staged                                       | `b.txt` added                     |
| None                        | everything is committed                                             | what the newest commit changed    |
| None                        | the newest commit is a merge of `main`, and everything is committed | `c.txt` added                     |
| The current state option    | everything is committed                                             | an empty list                     |
| `main`                      | `b.txt` is new and not staged                                       | `a.txt` modified, `c.txt` deleted |
| `main` and the split option | `b.txt` is new and not staged                                       | `a.txt` modified                  |
| `main` and both options     | `b.txt` is new and not staged                                       | `a.txt` modified, `b.txt` added   |
| None                        | the clone holds only the newest commit, and everything is committed | none: the command fails           |
| None                        | the repository has one commit, and everything is committed          | every file added                  |

---
id: GIT-ALL-003
dependencies:
  - GIT-ALL-001
  - GIT-CLI-001
  - GIT-CLI-002
---

# A failed repository command reports its cause

## Description

The cause of a failed repository command must be considered to be the one in the first column of this table if the
second column is true:

| Cause                 | Condition                                                                                                     | Detail                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| No repository         | the folder does not exist, or Git finds no repository                                                         | the folder                        |
| No Git                | the folder exists, and the Git program cannot be started                                                      | the program                       |
| Out of time           | the time limit passed                                                                                         | the time limit                    |
| Commit not found      | an argument given as the name of a commit, or `HEAD`, does not resolve to exactly one commit                  | the argument, or `HEAD`           |
| No shared history     | the command needs a branch point, the two commits have none, and their history is complete                    | the two commits                   |
| Incomplete history    | the command needs a commit that is missing because of an incomplete history, or the branch point is uncertain | that more history must be fetched |
| Several branch points | the command needs one branch point, and the two commits have several                                          | the branch points                 |
| Missing contents      | the command needs a folder or a file of a commit that a partial clone left out                                | that contents must be fetched     |
| Unreadable name       | the output would hold a path that is not valid UTF-8                                                          | a readable form of the path       |
| Conflicting arguments | the arguments are in conflict                                                                                 | the arguments in conflict         |
| Other                 | no other cause applies                                                                                        | Git's message, if there is one    |

A repository command must not fetch anything over the network.

## Rationale

Each cause has a different remedy. A script that receives an empty list in place of a failure skips the checks it should
have run. A command in a hook or in the background should not start a download that nobody expects.

## Acceptance criteria

- **GIT-ALL-003.1:** When a repository command fails, it writes no part of its output, unless writing the output is what
  failed.
- **GIT-ALL-003.2:** When a repository command reports a failure, the message gives the cause and its detail.
- **GIT-ALL-003.3:** When a repository command reports a failure in JSON, each cause has a value that no other cause
  has.
- **GIT-ALL-003.4:** When several causes apply, the message gives at least one of them.
- **GIT-ALL-003.5:** When a repository command runs, it fetches nothing over the network. If it needs something that
  only a fetch could supply, it fails.

## Examples

| Case                                                                                             | Cause              |
| ------------------------------------------------------------------------------------------------ | ------------------ |
| The name of a branch is mistyped                                                                 | Commit not found   |
| The command needs the parent of the current commit, in a clone that holds only the newest commit | Incomplete history |
| Two branches were started from separate first commits                                            | No shared history  |
| Git refuses the folder because another user owns it                                              | Other              |

---
id: GIT-ALL-003
dependencies:
  - GIT-ALL-001
  - GIT-CLI-001
  - GIT-CLI-002
---

# A caller learns what stopped a question from being answered

## Description

When a question cannot be answered, it is not answered, and the caller receives no part of an answer, unless writing the
answer is what failed. [GIT-CLI-001](GIT-CLI-001.md) says how the executable ends, and that it tells the caller why.

A failure must be considered to have the cause in the first column of this table if the second column is true:

| Cause                 | It is the cause if                                                                                                        | The caller also learns                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| No repository         | the folder of the question does not exist, or Git finds no repository from it                                             | the folder                                 |
| No Git                | the folder of the question exists, and the program of the Git command cannot be started or is given as a relative path    | the program                                |
| Out of time           | the time limit of the question passed                                                                                     | the time limit                             |
| Commit not found      | a text that the caller gave for a commit, or `HEAD`, is not the name of a commit, also when it fits several               | the text                                   |
| No shared history     | the question needs a branch point, the two commits have none, and no commit is missing from their history                 | the two commits                            |
| Incomplete history    | the question needs a commit that the repository lacks because its history is incomplete, or its branch point is uncertain | that more of the history has to be fetched |
| Several branch points | the question needs a single branch point, and the two commits have several                                                | the branch points                          |
| Unreadable name       | the answer would hold a path that is not valid UTF-8 text                                                                 | a readable form of the path                |
| Missing contents      | the question needs a folder or a file of a commit that a partial clone left out                                           | that contents have to be fetched           |
| Contradictory request | the request holds parts that do not go together                                                                           | those parts                                |
| Other                 | none of the other causes is true                                                                                          | the message that Git gave, if it gave one  |

When a question fails and the executable tells the caller why, the caller learns its cause, and what the third column
gives for it. A person learns them from the reason in plain text. A script learns them from the reason in JSON, in which
each cause has a value of its own that no other cause has. When several causes are true at once, the caller learns at
least one of them.

A question never fetches anything over the network: when it needs something that the repository lacks, it is not
answered.

## Rationale

A script that gets an empty list goes on as if nothing had changed, and skips the checks it should have run. Each cause
has a different remedy, so "it failed" is not enough. A clone that holds only the newest commits is the one people meet
most, in automated builds. Git gives the same silent answer for it as for two branches that share no history, and the
first is mended by fetching more history while the second cannot be mended at all. Git can fetch some missing things by
itself, but a question asked by a hook or in the background should not start a download that nobody expects.

## Acceptance criteria

- **GIT-ALL-003.1:** When a question cannot be answered, the caller receives no part of an answer, unless writing the
  answer is what failed.
- **GIT-ALL-003.2:** When a question fails and the executable gives the reason in plain text, the reason tells a person
  its cause.
- **GIT-ALL-003.3:** When a question fails and the executable gives the reason in JSON, a script that reads the reason
  can tell its cause from every other cause in the table.
- **GIT-ALL-003.4:** When a question fails and the executable gives a reason, the reason holds what the table's third
  column gives for its cause.
- **GIT-ALL-003.5:** When a question fails, the executable gives a reason, and several causes are true at once, the
  reason gives at least one of them.
- **GIT-ALL-003.6:** When a caller asks a question, nothing is fetched over the network. When the question needs
  something that the repository lacks, it is not answered.

## Examples

| Case                                                                                              | Right cause                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| The caller mistypes the name of a branch                                                          | Commit not found, with the text they typed |
| The question needs the parent of the current commit, in a clone that holds only the newest commit | Incomplete history                         |
| Two branches were started from separate first commits                                             | No shared history                          |
| Git refuses the folder because another user owns it                                               | Other, with Git's message                  |

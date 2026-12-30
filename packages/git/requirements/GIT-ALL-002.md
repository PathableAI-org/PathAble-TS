---
id: GIT-ALL-002
dependencies:
  - GIT-ALL-001
---

# Asking a question leaves the repository and other work alone

## Description

When a caller asks a question, the repository is afterwards as it was, in all of the following:

- the files in its folder;
- what is staged;
- its branches, its tags and the current commit;
- its stash.

Asking a question does not make another Git command that runs at the same time wait or fail. A question never waits for
input: when Git would ask the caller for something, such as a password, the question is not answered.

This package's requirements promise nothing about the answer to a question if something else changes the repository
while the question is being answered.

## Rationale

People and scripts ask questions in the middle of other work, from hooks and in the background. A question that changed
what is staged, or held a lock that a commit needs, would break the work it only wanted to know about. A script that
waits for a password looks as if it hangs.

## Acceptance criteria

- **GIT-ALL-002.1:** When a question has been asked, answered or not, the asking has changed none of the following:
  - the files in the repository's folder;
  - what is staged;
  - the branches, the tags and the current commit;
  - the stash.
- **GIT-ALL-002.2:** When another Git command runs in the repository while a question is being answered, the question
  does not make that command wait or fail.
- **GIT-ALL-002.3:** When Git would ask the caller for input to answer a question, the question is not answered, and
  nothing waits for that input.

## Examples

| Case                                             | Right answer                                      |
| ------------------------------------------------ | ------------------------------------------------- |
| The question is asked by a hook, during a commit | The commit goes on with what was staged before it |

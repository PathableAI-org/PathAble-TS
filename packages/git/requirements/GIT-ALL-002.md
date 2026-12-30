---
id: GIT-ALL-002
dependencies:
  - GIT-ALL-001
---

# A repository command leaves the caller's work alone

## Description

A repository command must not change a file in the repository's folder, what is staged, a branch, a tag, the current
commit or the stash. It must not wait for input.

This package's requirements promise nothing about the output of a repository command if something else changes the
repository while the command runs.

## Rationale

Hooks and background scripts run these commands in the middle of other work. A command that changed what is staged, or
held a lock that a commit needs, would break that work. A script that waits for a password looks as if it hangs.

## Acceptance criteria

- **GIT-ALL-002.1:** When a repository command has ended, whether it succeeded or failed, it has changed none of the
  following:
  - the files in the repository's folder;
  - what is staged;
  - the branches, the tags and the current commit;
  - the stash.
- **GIT-ALL-002.2:** When another Git command runs in the repository at the same time, the repository command does not
  make it wait or fail.
- **GIT-ALL-002.3:** When Git would ask for input, such as a password, the repository command fails without waiting for
  it.

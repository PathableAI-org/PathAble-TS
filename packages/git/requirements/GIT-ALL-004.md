---
id: GIT-ALL-004
dependencies:
  - GIT-ALL-001
---

# Git's display settings do not change the output

## Description

A Git setting must be considered a file setting if it decides any of the following:

- which files Git ignores;
- which entry Git stores for a file, such as a setting for the permission to run or for line endings.

A Git setting must be considered a display setting if it is not a file setting and it decides how Git compares or shows
changes, such as a setting for rename detection or for quoted file names.

## Rationale

A check that passes on one machine and fails on another because of one person's display settings is hard to explain.
File settings differ: they say what a commit from that machine would hold.

## Acceptance criteria

- **GIT-ALL-004.1:** When a repository command runs, no display setting changes its output, wherever the setting is
  made.
- **GIT-ALL-004.2:** When the output of a repository command depends on the files in the repository's folder, the file
  settings that Git finds apply.

## Examples

| Setting                                                               | Outcome                  |
| --------------------------------------------------------------------- | ------------------------ |
| Rename detection is on for one person and off for another             | Both get the same output |
| A person's own ignore list, outside the repository, names `notes.txt` | `notes.txt` is ignored   |
| Git is set to ignore the permission to run, and a file gained it      | The file has not changed |

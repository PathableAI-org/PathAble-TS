---
id: GIT-ALL-004
dependencies:
  - GIT-ALL-001
---

# An answer does not depend on how a person likes Git to look

## Description

A Git setting must be considered a file setting if it decides any of the following:

- which files Git ignores;
- which entry Git would store for a file in the folder, such as one that turns off the permission to run or converts
  line endings.

A Git setting must be considered a presentation setting if it is not a file setting and it decides how Git compares or
shows what it finds, such as one that turns on rename detection, puts file names in quotes or gives paths from the
current folder. When a caller asks a question, file settings count, and presentation settings make no difference to the
answer. That holds wherever the setting is made: for the person, for the machine, for the repository or in the
environment.

## Rationale

A check that passes on one machine and fails on another, because one person has Git show renames differently, costs
hours to explain. File settings are different: they say what the person's files are. A file that a person's own ignore
list names would never be committed, so an answer that lists it would be wrong.

## Acceptance criteria

- **GIT-ALL-004.1:** When a caller asks a question, a presentation setting makes no difference to the answer.
- **GIT-ALL-004.2:** When a caller asks a question whose answer depends on the files in the folder, the file settings
  that Git finds decide which files are ignored and which entry each file has.

## Examples

| Case                                                                                   | Right answer             |
| -------------------------------------------------------------------------------------- | ------------------------ |
| The person has rename detection turned on, and another person has it turned off        | The same answer for both |
| The person's own ignore list, outside the repository, names `notes.txt`                | `notes.txt` is ignored   |
| The repository has the permission to run turned off, and a file gained that permission | The file has not changed |

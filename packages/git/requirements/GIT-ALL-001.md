---
id: GIT-ALL-001
dependencies:
  - GIT-CLI-001
---

# Options set the folder, the Git program and the time limit

## Description

A repository command must accept the following options:

| Option      | Value                                                             | Default                  |
| ----------- | ----------------------------------------------------------------- | ------------------------ |
| Folder      | a path, absolute or relative to the current folder                | the current folder       |
| Git program | a program, with any arguments that go before the executable's own | `git`, without arguments |
| Time limit  | a period                                                          | none                     |

The default of an option must not depend on an environment variable. The program of the Git program option must be one
of the following:

- a name without a path separator, which the machine's search path finds;
- an absolute path;
- a relative path with a path separator, such as `./git.sh`, which is taken from the current folder.

An environment variable must be considered a location variable if it tells Git where any of the following is:

- the repository;
- the files of the repository;
- what is staged;
- the stored commits and contents.

`GIT_DIR` and `GIT_INDEX_FILE` are location variables.

A Git program must be considered faithful if it does what a supported version of Git would do with the same folder,
arguments and environment. A version of Git must be considered supported if it is not older than 2.39.5. A script, or a
program that runs Git in a container, may be a Git program.

This package's requirements promise nothing about any of the following:

- the output of a repository command whose Git program starts and is not faithful, or what that program does to the
  repository;
- a process that the Git program itself started, after the time limit;
- a repository command on an operating system that the runtime, or Effect's platform package for that runtime, does not
  support.

## Rationale

Most callers are in the repository they want to know about and have `git` installed, so the defaults need no options.
Git sets location variables when it runs a hook. A hook that names another repository's folder would silently get the
wrong repository if they still applied.

## Acceptance criteria

- **GIT-ALL-001.1:** When a repository command runs without the folder option, it reports on the repository that Git
  finds from the current folder, with every location variable in effect.
- **GIT-ALL-001.2:** When a repository command runs with the folder option, it reports on the repository that Git finds
  from that folder, with no location variable in effect. A relative path is taken from the current folder.
- **GIT-ALL-001.3:** When the folder is inside a repository and not its root, the repository command reports on the
  whole repository, unless a location variable in effect makes Git take that folder as the root.
- **GIT-ALL-001.4:** When a repository command runs without the Git program option, the executable starts the `git` that
  the search path finds.
- **GIT-ALL-001.5:** When a repository command runs with the Git program option, the executable starts that program in
  the folder, with each argument of the option unchanged and before its own arguments.
- **GIT-ALL-001.6:** When the program is given as a relative path, the executable starts the program at that path from
  the current folder, also when the folder option names another folder.
- **GIT-ALL-001.7:** When the executable cannot start the Git program, the repository command fails, and the executable
  starts no other program as Git.
- **GIT-ALL-001.8:** When the time limit passes before a repository command starts to write its output, the command
  fails, and the Git program that it started is stopped.
- **GIT-ALL-001.9:** When a repository command runs without the time limit option, it does not fail because of the time
  it takes.
- **GIT-ALL-001.10:** When a repository command runs without one of these options, no environment variable changes the
  default of that option.

## Examples

| Case                                                                                           | Outcome                                               |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| A hook of repository A runs a command with the folder of repository B                          | The command reports on B                              |
| A hook of repository A runs a command without the folder option                                | The command reports on A                              |
| The Git program is a script that runs Git in a container, with the same folder and environment | The command uses the Git inside the container         |
| The Git program is `./git.sh`, and the folder option names another folder                      | The command starts the `git.sh` of the current folder |
| The Git program is a name that is not on the search path, and `git` is                         | The command fails                                     |

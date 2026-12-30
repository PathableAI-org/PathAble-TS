---
id: GIT-ALL-001
dependencies:
  - GIT-CLI-001
---

# The caller decides where and how Git is started

## Description

The caller is a person at a terminal, or a script that starts the executable. When the caller asks a question, the
executable starts Git to answer it. A question has three settings, and the caller may give each of them as an option of
the request:

- the folder that the question is about;
- the Git command, which is the program that the executable starts as Git, with any arguments that go before the
  executable's own;
- the time limit.

When a question leaves a setting out, the setting has its default. The default folder must be the folder that the
executable was started in. The default Git command must be `git`, without arguments, as the machine's search path finds
it. The default time limit must be none. No environment variable gives a setting another default.

**The folder.** When a caller asks a question, the answer is about the repository that Git finds from the folder of the
question, and about the whole of that repository, also when the folder is one inside it. A relative folder is taken from
the folder that the executable was started in.

A variable must be considered a location variable if it is an environment variable by which Git is told where any of the
following is:

- the repository;
- the files of the repository;
- what is staged;
- the stored commits and contents.

`GIT_DIR` and `GIT_INDEX_FILE` are location variables. Git sets some of them itself when it runs a hook. When the
question names a folder, location variables make no difference to the answer. When the question names none, the answer
is about the repository, the files and the staged changes that they name, and what none of them names is what Git finds
from the folder that the executable was started in.

**The Git command.** The program of a Git command must be any of the following:

- a name that the machine's search path finds;
- an absolute path.

When the program is given as a relative path, such as `./git.sh`, the question is not answered.

The executable starts the Git command in the folder of the question. The command receives each of the caller's arguments
unchanged, whatever characters it holds, and before the executable's own. When the program cannot be started, the
question is not answered, and the executable starts no other program as Git in its place.

A Git command must be considered faithful if it does what a supported version of Git, started in the same folder with
the same arguments and environment, would do. A version of Git must be considered supported if it is not older than the
oldest supported version. The oldest supported version must be 2.39.5. A script, or a program that runs Git in a
container, may be a Git command. The caller sees to it that the command is faithful, for example that a container shows
Git the same folder.

**The time limit.** The time of a question runs from the moment the executable receives it until it starts to write the
answer. When the time limit passes before then, the question is not answered, and the executable stops the program that
it started as Git.

This package's requirements promise nothing about the answer to a question, or about what its Git command does to the
repository or to other work, if that command starts and is not faithful. They still promise what happens when the
command cannot be started or runs out of time. They promise nothing about a question on an operating system that the
runtime, or Effect's platform package for that runtime, does not support.

This requirement promises nothing about what a Git command itself has started, such as a process inside a container,
after the time limit has passed.

## Rationale

Most callers stand in the repository they ask about and have `git` installed, so they should not have to say anything.
Others have several repositories, a `git` in an unusual place or one that runs only in a container.

A hook that asks about another repository is the case that goes wrong unseen. Git has set variables for the repository
the hook runs in, and with those in force it answers about that one: files that nobody touched are reported as deleted.
A time limit that nobody asked for would fail on slow machines only, so there is none until the caller gives one. Git is
started in the folder of the question, so a relative path to a program could mean two different files.

## Acceptance criteria

- **GIT-ALL-001.1:** When a caller asks a question that leaves out the folder, and no location variable is set, the
  answer is about the repository that Git finds from the folder that the executable was started in.
- **GIT-ALL-001.2:** When a caller asks a question that names a folder, the answer is about the repository that Git
  finds from that folder, and location variables make no difference to it. A relative folder is taken from the folder
  that the executable was started in.
- **GIT-ALL-001.3:** When a caller asks a question that names no folder while location variables are set, the answer is
  about the repository, the files and the staged changes that they name. What none of them names is what Git finds from
  the folder that the executable was started in.
- **GIT-ALL-001.4:** When the folder of a question is one inside a repository, the answer is about the whole repository.
- **GIT-ALL-001.5:** When a caller asks a question that leaves out the Git command, the executable starts the `git` that
  the machine's search path finds.
- **GIT-ALL-001.6:** When a caller asks a question that gives a Git command, the executable starts that program, in the
  folder of the question, and the program receives each of the caller's arguments unchanged, before the executable's
  own.
- **GIT-ALL-001.7:** When the program of the Git command cannot be started, the question is not answered, and the
  executable starts no other program as Git.
- **GIT-ALL-001.8:** When a caller asks a question that leaves out the time limit, the question does not fail for the
  time it takes.
- **GIT-ALL-001.9:** When the time limit of a question passes before the executable starts to write the answer, the
  question is not answered, and the program that the executable started as Git is stopped.
- **GIT-ALL-001.10:** When a question leaves out a setting, no environment variable gives that setting another default.
- **GIT-ALL-001.11:** When the program of a Git command is given as a relative path, the question is not answered.

## Examples

| Case                                                                          | Right answer                                    |
| ----------------------------------------------------------------------------- | ----------------------------------------------- |
| No folder is named, and the caller is in `docs/` of a repository              | It is about the whole repository                |
| A hook of repository A asks about the folder of repository B                  | It is about B                                   |
| A hook of repository A asks a question and names no folder                    | It is about A                                   |
| The Git command is `docker` with the arguments `exec`, `tools` and `git`      | The answer that Git gives inside the container  |
| The Git command is the absolute path of a shell script whose name has a space | The script is started, and its answer is used   |
| The Git command is a name that is not on the search path, and `git` is        | None: the question fails, and `git` is not used |

---
id: GIT-CLI-001
dependencies: []
---

# An application runs the package's executable through its package manager

## Description

The package provides an executable. In this requirement, the caller is a person at a terminal, or a script that starts
the executable, such as a shell script, a Git hook or a step in an automated build. An application must be considered
one package with its own `package.json`, also when the package is a member of a workspace.

The package manager of an application must be the one that installed its dependencies. A package manager must be
considered supported if it is any of the following, in a version that this package supports:

- pnpm;
- npm.

A command must be considered a package manager command of an application if it starts the executable in any of the
following ways:

- from an entry under `scripts` in the application's `package.json`, when the application's package manager runs that
  entry;
- directly through the application's package manager, in the application: with `pnpm exec` for pnpm, and with `npm exec`
  or `npx` for npm.

A runtime must be considered supported if it is any of the following, in a version that this package supports:

- Node.js;
- Bun;
- Deno.

A package manager command must be considered to choose a runtime if it makes that runtime execute the executable. A
command that only starts a runtime's own program, which then starts the executable on Node.js, chooses none. The runtime
of a package manager command that chooses none must be Node.js.

An application must be considered in conflict with this package if it uses a version of Effect that this package does
not support. An application that uses no Effect of its own is not in conflict.

When a supported package manager installs an application that lists this package, this package does not make the
installation fail, also when npm has no setting for JSR packages, unless the application is in conflict with this
package.

An application must be considered ready for a package manager command if all of the following are true:

- the application's own `package.json` lists this package as a dependency or a development dependency;
- the application is not in conflict with this package;
- the application's package manager is supported, and it has installed that dependency in the application;
- if that package manager is npm and the command chooses Deno, npm was set to fetch JSR packages from the JSR registry
  when it installed that dependency;
- the runtime of the command is supported, and the machine has it;
- the executable can start a version of Git that this package supports, on the machine or through a program that the
  caller names;
- the command gives its runtime every permission that the executable needs, if that runtime asks for permissions.

The request of a command must be considered what the package manager and the runtime pass on to the executable. An
option that the package manager or the runtime keeps for itself is no part of it.

A request to the executable must be considered handled if the executable receives it and does not fail because a
program, a package or a built file that the executable needs is missing from the application or the machine.

When a caller sends the executable a request with a package manager command that the application is ready for, the
request is handled on the runtime of that command. The caller need not install another package or another runtime, build
anything or change a setting of the package manager or the runtime first, apart from the npm setting for JSR packages if
the command chooses Deno.

A request must be considered answered if the executable has written its whole answer. A request must be considered not
answered if the executable could not write its whole answer, such as to a file on a full disk or to a program that
stopped reading.

When the caller asks for the version, the executable reports the version of this package that is installed in the
application. When the executable has answered a request, it ends with exit status zero, also when the answer is "no" or
that nothing was found. When it has received a request and not answered it, for any reason, it ends with a non-zero exit
status, and it tells the caller why, unless the executable itself was ended from outside before it could. It gives the
reason apart from its answers, so that a script that reads the answer does not receive the reason in its place. A
request about a repository has no answer when Git finds no repository for it.

This requirement promises nothing for any of the following:

- an application whose own `package.json` does not list this package, also when another dependency or the root of its
  workspace does;
- an application that is in conflict with this package;
- a runtime that is not supported, a browser included;
- Deno in an application that npm installed without the setting that makes it fetch JSR packages from the JSR registry;
- a global installation;
- a package manager that is not supported;
- any other way of starting the executable.

What a caller can ask the executable, apart from its version, is left to other requirements.

## Rationale

A person at a terminal, a build step and a Git hook often need one answer about a repository, and writing a program to
get it costs more than the answer is worth. An executable that comes with the application's other dependencies is at the
version the application chose, on every machine. A team that works on Bun or Deno may have no Node.js on its machines,
and should not need it for this one command. A caller that has to install something more finds out only when the command
fails on another machine.

A script reads the exit status to decide whether to go on, so a failure that looks like success lets a build continue on
a wrong answer. An answer that was cut off looks like a complete one, so only the exit status tells them apart. An exit
status alone does not tell a person what to fix, and a reason mixed into the answers could be taken for one.

## Acceptance criteria

- **GIT-CLI-001.1:** When a caller sends the executable a request with a package manager command from an entry under
  `scripts`, and the application is ready for that command, the request is handled.
- **GIT-CLI-001.2:** When a caller sends the executable a request with a package manager command that uses `pnpm exec`,
  `npm exec` or `npx`, and the application is ready for that command, the request is handled.
- **GIT-CLI-001.3:** When a caller sends the executable a request with a package manager command that the application is
  ready for, the request is handled without the caller having done any of the following:
  - installed another package, in the application or globally;
  - installed another runtime;
  - built anything;
  - changed a setting of the package manager or the runtime, unless the command chooses Deno and the setting is the one
    that makes npm fetch JSR packages from the JSR registry.
- **GIT-CLI-001.4:** When a caller asks the executable for its version, with a package manager command that the
  application is ready for, the executable reports the version of this package that is installed in that application.
- **GIT-CLI-001.5:** When the executable has answered a request, it ends with exit status zero, also when the answer is
  "no" or that nothing was found.
- **GIT-CLI-001.6:** When the executable has received a request and not answered it, for any reason, it ends with a
  non-zero exit status. A request about a repository, when Git finds no repository for it, is one that it has not
  answered. So is a request whose answer it could not write whole.
- **GIT-CLI-001.7:** When the executable has received a request and not answered it, it tells the caller why, unless the
  executable itself was ended from outside before it could.
- **GIT-CLI-001.8:** When the executable tells the caller why it has not answered, a script that reads the executable's
  answers does not receive the reason as one.
- **GIT-CLI-001.9:** When a caller sends the executable a request with a package manager command that chooses a
  supported runtime, and the application is ready for that command, the executable runs on that runtime.
- **GIT-CLI-001.10:** When a caller sends the executable a request with a package manager command that chooses no
  runtime, and the application is ready for that command, the executable runs on Node.js.
- **GIT-CLI-001.11:** When a supported package manager installs an application that lists this package, this package
  does not make the installation fail, also when npm has no setting for JSR packages, unless the application is in
  conflict with this package.

## Examples

| Case                                                                                                         | Right answer                                                    |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| The application lists this package as a development dependency only                                          | The request is handled                                          |
| npm installed the application, with no setting changed, and the command chooses no runtime                   | The request is handled, on Node.js                              |
| npm installed the application, set to fetch JSR packages from the JSR registry, and the command chooses Deno | The request is handled, on Deno                                 |
| Two applications on one machine have different versions of this package                                      | Each one's executable reports its own version                   |
| The command chooses Bun, and the machine has no Node.js                                                      | The request is handled, on Bun                                  |
| The command chooses no runtime, and the machine has Node.js and Deno                                         | The request is handled, on Node.js                              |
| The caller asks which files changed, and none did                                                            | It ends with exit status zero                                   |
| The caller asks for something the executable does not know                                                   | It ends with a non-zero exit status and says why                |
| The caller asks which files changed in a folder that is in no repository                                     | It ends with a non-zero exit status and says why                |
| The caller asks which files changed, `git` is missing from the machine, and the caller names no other        | It ends with a non-zero exit status and says why                |
| The caller sends the answer to a file, and the disk is full                                                  | It ends with a non-zero exit status and says why                |
| The caller runs `npm exec <command> --version`, and npm keeps `--version` for itself                         | npm answers, and the executable gets no request for its version |

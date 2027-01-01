@concurrent
Feature: An application runs the executable through its package manager

  Each scenario names the one runtime that works on its machine. The others are there, and fail when anything starts them,
  so a command that succeeds ran on that one.

  Rule: The package installs, and the executable starts on the runtime that the command chooses

    @GIT-CLI-001.11
    Scenario Outline: <manager> installs an application that lists the package
      Given only Node.js works on the machine
      And an application that lists the package
      When <manager> installs it
      Then it succeeds

      Examples:
        | manager |
        | npm     |
        | pnpm    |

    @GIT-CLI-001.1 @GIT-CLI-001.3 @GIT-CLI-001.5
    Scenario Outline: <manager> runs a script, on <runtime>
      Given only <runtime> works on the machine
      And an application that <manager> installed
      When <manager> runs the script "<script>"
      Then it succeeds
      And the answer contains "<runtime>"

      @GIT-CLI-001.10
      Examples: The script chooses no runtime
        | manager | runtime | script                 |
        | npm     | Node.js | pathable-git --version |
        | pnpm    | Node.js | pathable-git --version |

      @GIT-CLI-001.9
      Examples: The script chooses a runtime
        | manager | runtime | script                                                 |
        | npm     | Bun     | bun --bun pathable-git --version                       |
        | pnpm    | Bun     | bun --bun pathable-git --version                       |
        | npm     | Deno    | deno run -A npm:@pathableai/git/pathable-git --version |
        | pnpm    | Deno    | deno run -A npm:@pathableai/git/pathable-git --version |

    # `npx bun` would download Bun instead of using the machine's, so npm gets the whole command with `-c`.
    @GIT-CLI-001.2 @GIT-CLI-001.3 @GIT-CLI-001.5
    Scenario Outline: A caller starts it directly with <command>
      Given only <runtime> works on the machine
      And an application that <manager> installed
      When I run "<command>"
      Then it succeeds
      And the answer contains "<runtime>"

      @GIT-CLI-001.10
      Examples: The command chooses no runtime
        | manager | runtime | command                              |
        | npm     | Node.js | npm exec -c 'pathable-git --version' |
        | npm     | Node.js | npx -c 'pathable-git --version'      |
        | pnpm    | Node.js | pnpm exec pathable-git --version     |

      @GIT-CLI-001.9
      Examples: The command chooses a runtime
        | manager | runtime | command                                                              |
        | npm     | Bun     | npm exec -c 'bun --bun pathable-git --version'                       |
        | npm     | Bun     | npx -c 'bun --bun pathable-git --version'                            |
        | pnpm    | Bun     | pnpm exec bun --bun pathable-git --version                           |
        | npm     | Deno    | npm exec -c 'deno run -A npm:@pathableai/git/pathable-git --version' |
        | npm     | Deno    | npx -c 'deno run -A npm:@pathableai/git/pathable-git --version'      |
        | pnpm    | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git --version     |

    @GIT-CLI-001.4
    Scenario Outline: On <runtime>, it reports the version <version> that its application installed
      Given only <runtime> works on the machine
      And an application that pnpm installed with version <version> of the package
      When I run "<command> --version"
      Then the answer contains "<version>"

      Examples:
        | runtime | version | command                                                |
        | Node.js | 7.3.1   | pnpm exec pathable-git                                 |
        | Node.js | 7.2.0   | pnpm exec pathable-git                                 |
        | Bun     | 7.3.1   | pnpm exec bun --bun pathable-git                       |
        | Bun     | 7.2.0   | pnpm exec bun --bun pathable-git                       |
        | Deno    | 7.3.1   | pnpm exec deno run -A npm:@pathableai/git/pathable-git |
        | Deno    | 7.2.0   | pnpm exec deno run -A npm:@pathableai/git/pathable-git |

  Rule: A request without an answer fails, and only standard error says why

    # Effect's command line has a `--wizard` option of its own, which the executable must not offer: cancelled, it
    # succeeds.
    @GIT-CLI-001.6 @GIT-CLI-001.7 @GIT-CLI-001.8
    Scenario Outline: On <runtime>, it refuses <request>
      Given only <runtime> works on the machine
      And an application that pnpm installed
      When I run "<command> <request>"
      Then it fails
      And the reason contains "<request>"
      And there is no answer

      Examples:
        | runtime | request         | command                                                |
        | Node.js | not-a-question  | pnpm exec pathable-git                                 |
        | Node.js | --not-an-option | pnpm exec pathable-git                                 |
        | Node.js | --wizard        | pnpm exec pathable-git                                 |
        | Bun     | not-a-question  | pnpm exec bun --bun pathable-git                       |
        | Bun     | --not-an-option | pnpm exec bun --bun pathable-git                       |
        | Bun     | --wizard        | pnpm exec bun --bun pathable-git                       |
        | Deno    | not-a-question  | pnpm exec deno run -A npm:@pathableai/git/pathable-git |
        | Deno    | --not-an-option | pnpm exec deno run -A npm:@pathableai/git/pathable-git |
        | Deno    | --wizard        | pnpm exec deno run -A npm:@pathableai/git/pathable-git |

    # Without a permission, Deno fails inside the executable, where nothing expects it.
    @GIT-CLI-001.6 @GIT-CLI-001.7 @GIT-CLI-001.8
    Scenario: It fails for a reason that it does not expect
      Given only Deno works on the machine
      And an application that pnpm installed
      When I run "pnpm exec deno run --no-prompt npm:@pathableai/git/pathable-git --version"
      Then it fails
      And the reason contains "NotCapable"
      And there is no answer

  Rule: A request whose answer is not written whole fails and says why

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario Outline: On <runtime>, the disk is full
      Given only <runtime> works on the machine
      And an application that pnpm installed
      When I run "<command> version" with its answer going to a full disk
      Then it fails
      And the reason is that the disk is full

      Examples:
        | runtime | command                                                |
        | Node.js | pnpm exec pathable-git                                 |
        | Bun     | pnpm exec bun --bun pathable-git                       |
        | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git |

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario Outline: On <runtime>, only part of the answer fits
      Given only <runtime> works on the machine
      And an application that pnpm installed
      When I run "<command> --completions bash" with its answer going to a file that holds only part of it
      Then it fails
      And the reason is that the file is too large

      Examples:
        | runtime | command                                                |
        | Node.js | pnpm exec pathable-git                                 |
        | Bun     | pnpm exec bun --bun pathable-git                       |
        | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git |

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario Outline: On <runtime>, the reader of the answer has stopped
      Given only <runtime> works on the machine
      And an application that pnpm installed
      When I run "<command> version" with its answer going to a reader that has stopped
      Then it fails
      And the reason is that the pipe is broken

      Examples:
        | runtime | command                                                |
        | Node.js | pnpm exec pathable-git                                 |
        | Bun     | pnpm exec bun --bun pathable-git                       |
        | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git |

@concurrent
Feature: A request that gets no whole answer fails and says why

  How a process ends and writes differs between the runtimes, so each of them is tried.

  Rule: The reason goes to standard error only

    # Effect's command line has a `--wizard` option of its own, which the executable must not offer: cancelled, it
    # succeeds.
    @GIT-CLI-001.6 @GIT-CLI-001.7 @GIT-CLI-001.8
    Scenario Outline: On <runtime>, it refuses <request>
      Given only <runtime> works on the machine
      And an application that pnpm installed with version 7.3.1 of the package
      When a caller there runs "<command> <request>"
      Then it fails
      And the reason contains "<request>"
      And there is no answer

      Examples:
        | runtime | request         | command                                                |
        | Node.js | not-a-question  | pnpm exec pathable-git                                 |
        | Bun     | not-a-question  | pnpm exec bun --bun pathable-git                       |
        | Deno    | not-a-question  | pnpm exec deno run -A npm:@pathableai/git/pathable-git |
        | Node.js | --not-an-option | pnpm exec pathable-git                                 |
        | Node.js | --wizard        | pnpm exec pathable-git                                 |

    # Without a permission, Deno fails inside the executable, where nothing expects it.
    @GIT-CLI-001.6 @GIT-CLI-001.7 @GIT-CLI-001.8
    Scenario: It fails for a reason that it does not expect
      Given only Deno works on the machine
      And an application that pnpm installed with version 7.3.1 of the package
      When a caller there runs "pnpm exec deno run --no-prompt npm:@pathableai/git/pathable-git version"
      Then it fails
      And the reason contains "NotCapable"
      And there is no answer

  Rule: An answer that is not written whole is a failure

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario Outline: On <runtime>, the disk is full
      Given only <runtime> works on the machine
      And an application that pnpm installed with version 7.3.1 of the package
      When a caller there runs "<command> version" with the answer going to a full disk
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
      And an application that pnpm installed with version 7.3.1 of the package
      When a caller there runs "<command> --completions bash" with the answer going to a file that holds only part of it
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
      And an application that pnpm installed with version 7.3.1 of the package
      When a caller there runs "<command> version" with the answer going to a reader that has stopped
      Then it fails
      And the reason is that the pipe is broken

      Examples:
        | runtime | command                                                |
        | Node.js | pnpm exec pathable-git                                 |
        | Bun     | pnpm exec bun --bun pathable-git                       |
        | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git |

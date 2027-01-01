@concurrent
Feature: The version command reports the installed version and the runtime it ran on

  Each scenario names the one runtime that works on its machine. The others are there, and fail when anything starts them,
  so a command that succeeds ran on that one.

  @GIT-CLI-001.1 @GIT-CLI-001.3 @GIT-CLI-001.4 @GIT-CLI-001.5 @GIT-CLI-001.11
  Scenario Outline: From a script that <manager> runs, on <runtime>
    Given only <runtime> works on the machine
    And an application that <manager> installed with version 7.3.1 of the package
    When <manager> runs the script "<script>"
    Then it succeeds
    And the answer contains "7.3.1"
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
  @GIT-CLI-001.2 @GIT-CLI-001.3 @GIT-CLI-001.4 @GIT-CLI-001.5 @GIT-CLI-001.11
  Scenario Outline: With <command>
    Given only <runtime> works on the machine
    And an application that <manager> installed with version 7.3.1 of the package
    When a caller there runs "<command>"
    Then it succeeds
    And the answer contains "7.3.1"
    And the answer contains "<runtime>"

    @GIT-CLI-001.10
    Examples: The command chooses no runtime
      | manager | runtime | command                            |
      | npm     | Node.js | npm exec -c 'pathable-git version' |
      | npm     | Node.js | npx -c 'pathable-git version'      |
      | pnpm    | Node.js | pnpm exec pathable-git version     |

    @GIT-CLI-001.9
    Examples: The command chooses a runtime
      | manager | runtime | command                                                            |
      | npm     | Bun     | npm exec -c 'bun --bun pathable-git version'                       |
      | npm     | Bun     | npx -c 'bun --bun pathable-git version'                            |
      | pnpm    | Bun     | pnpm exec bun --bun pathable-git version                           |
      | npm     | Deno    | npm exec -c 'deno run -A npm:@pathableai/git/pathable-git version' |
      | npm     | Deno    | npx -c 'deno run -A npm:@pathableai/git/pathable-git version'      |
      | pnpm    | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git version     |

  @GIT-CLI-001.4
  Scenario Outline: In an application with another version, on <runtime>
    Given only <runtime> works on the machine
    And an application that pnpm installed with version 7.2.0 of the package
    When a caller there runs "<command>"
    Then it succeeds
    And the answer contains "7.2.0"

    Examples:
      | runtime | command                                                        |
      | Node.js | pnpm exec pathable-git version                                 |
      | Bun     | pnpm exec bun --bun pathable-git version                       |
      | Deno    | pnpm exec deno run -A npm:@pathableai/git/pathable-git version |

@concurrent
Feature: The version command reports the installed version and the runtime it ran on

  The run decides the runtime and the package manager. The other runtimes are on the machine too, and fail when anything
  starts them, so a command that succeeds ran on the run's own. A run on Bun or Deno shows that the executable runs on a
  chosen runtime, and a run on Node.js that it runs there when none is chosen.

  @GIT-CLI-001.2 @GIT-CLI-001.3 @GIT-CLI-001.4 @GIT-CLI-001.5 @GIT-CLI-001.9 @GIT-CLI-001.10 @GIT-CLI-001.11
  Scenario: A caller runs the command
    Given an application with version 7.3.1 of the package
    When I run "version"
    Then it succeeds
    And the answer contains "7.3.1"
    And the answer names the runtime

  # `npx bun` would download Bun instead of using the machine's, so npx gets the whole command with `-c`.
  @only-npm @GIT-CLI-001.2 @GIT-CLI-001.3 @GIT-CLI-001.4 @GIT-CLI-001.5 @GIT-CLI-001.9 @GIT-CLI-001.10 @GIT-CLI-001.11
  Scenario: A caller runs the command with npx
    Given an application with version 7.3.1 of the package
    When I run "version" with npx
    Then it succeeds
    And the answer contains "7.3.1"
    And the answer names the runtime

  @GIT-CLI-001.1 @GIT-CLI-001.3 @GIT-CLI-001.4 @GIT-CLI-001.5 @GIT-CLI-001.9 @GIT-CLI-001.10 @GIT-CLI-001.11
  Scenario: A script of the application runs the command
    Given an application with version 7.3.1 of the package
    When I run a script that asks for the version
    Then it succeeds
    And the answer contains "7.3.1"
    And the answer names the runtime

  @GIT-CLI-001.4
  Scenario: The application has another version
    Given an application with version 7.2.0 of the package
    When I run "version"
    Then it succeeds
    And the answer contains "7.2.0"

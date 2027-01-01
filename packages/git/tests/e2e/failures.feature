@concurrent
Feature: A request that gets no whole answer fails and says why

  Rule: The reason goes to standard error only

    # Effect's command line has a `--wizard` option of its own, which the executable must not offer: cancelled, it
    # succeeds.
    @GIT-CLI-001.6 @GIT-CLI-001.7 @GIT-CLI-001.8
    Scenario Outline: It refuses <request>
      Given an application with version 7.3.1 of the package
      When I run "<request>"
      Then it fails
      And the reason contains "<request>"
      And there is no answer

      Examples:
        | request         |
        | not-a-question  |
        | --not-an-option |
        | --wizard        |

    # Without a permission, Deno fails inside the executable, where nothing expects it.
    @only-deno @GIT-CLI-001.6 @GIT-CLI-001.7 @GIT-CLI-001.8
    Scenario: It fails for a reason that it does not expect
      Given an application with version 7.3.1 of the package
      When I run "version" without any permission
      Then it fails
      And the reason contains "NotCapable"
      And there is no answer

  Rule: An answer that is not written whole is a failure

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario: The disk is full
      Given an application with version 7.3.1 of the package
      When I run "version" with the answer going to a full disk
      Then it fails
      And the reason is that the disk is full

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario: Only part of the answer fits
      Given an application with version 7.3.1 of the package
      When I run "--completions bash" with the answer going to a file that holds only part of it
      Then it fails
      And the reason is that the file is too large

    @GIT-CLI-001.6 @GIT-CLI-001.7
    Scenario: The reader of the answer has stopped
      Given an application with version 7.3.1 of the package
      When I run "version" with the answer going to a reader that has stopped
      Then it fails
      And the reason is that the pipe is broken

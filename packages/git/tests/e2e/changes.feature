@fails @concurrent
Feature: The changes command compares two commits, or a commit with the current state

  Rule: On a branch that split from main

    The current branch, topic, split from main and changed a.txt, and main has since added c.txt. Two older commits come
    before the one where they split, so that a clone can lack both or only the first.

    Background:
      Given a new repository
      And a commit that adds "a.txt"
      And a commit that adds "same.txt"
      And a commit that changes "a.txt"
      And a new branch "topic" is checked out
      And a commit that changes "a.txt"
      And the branch "main" is checked out
      And a commit that adds "c.txt"
      And the branch "topic" is checked out

    # Without an option

    @GIT-LIST-001.1
    Scenario: Without arguments, a new file is an uncommitted change
      Given the new file "b.txt"
      When I run "changes"
      Then it lists these changes:
        | change | path  |
        | added  | b.txt |

    @GIT-LIST-001.1
    Scenario: Without arguments, an edit is an uncommitted change
      Given an edit of "same.txt"
      When I run "changes"
      Then it lists these changes:
        | change   | path     |
        | modified | same.txt |

    @GIT-LIST-001.1
    Scenario: Without arguments, a staged edit is an uncommitted change
      Given an edit of "same.txt"
      And "same.txt" is staged
      When I run "changes"
      Then it lists these changes:
        | change   | path     |
        | modified | same.txt |

    @GIT-LIST-001.1
    Scenario: Without arguments, an edit that only the content shows is an uncommitted change
      Given an edit of "same.txt" that keeps its size and times
      When I run "changes"
      Then it lists these changes:
        | change   | path     |
        | modified | same.txt |

    @GIT-LIST-001.1
    Scenario: Without arguments, uncommitted changes need no older commit
      Given a clone with only the newest 1 commit of each branch
      And the new file "b.txt"
      When I run "changes"
      Then it lists these changes:
        | change | path  |
        | added  | b.txt |

    @GIT-LIST-001.2
    Scenario: Without arguments or uncommitted changes, it shows what the current commit changed
      When I run "changes"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    @GIT-LIST-001.2
    Scenario: A staged edit that the folder no longer has is no uncommitted change
      Given an edit of "same.txt"
      And "same.txt" is staged
      And "same.txt" in the folder is put back as it is in "HEAD"
      When I run "changes"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    @GIT-LIST-001.2
    Scenario: A clone that has the parent of the current commit is enough to show what the commit changed
      Given a clone with only the newest 2 commits of each branch
      When I run "changes"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    @GIT-LIST-001.2
    Scenario: Without arguments or uncommitted changes, a merge shows what it brought in
      Given a merge of "main"
      When I run "changes"
      Then it lists these changes:
        | change | path  |
        | added  | c.txt |

    @GIT-LIST-001.4
    Scenario: One commit is compared with the current commit, without uncommitted changes
      Given an edit of "same.txt"
      And "same.txt" is staged
      And the new file "b.txt"
      When I run "changes main"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |
        | deleted  | c.txt |

    @GIT-LIST-001.5
    Scenario: The first of two commits is compared with the second, wherever the current commit is
      Given the commit "main~1" is checked out
      When I run "changes topic main"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |
        | added    | c.txt |

    # With an option

    @GIT-LIST-001.6
    Scenario: With the split option, the branch point is compared with the current commit
      Given an edit of "same.txt"
      And "same.txt" is staged
      And the new file "b.txt"
      When I run "changes main --merge-base"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    @GIT-LIST-001.6
    Scenario: A clone that has the branch point is enough to compare it with the current commit
      Given a clone with only the newest 2 commits of each branch
      When I run "changes origin/main --merge-base"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    # A missing commit older than the branch point leaves no doubt about it.
    @GIT-LIST-001.6
    Scenario: A clone that also has a commit before the branch point is enough
      Given a clone with only the newest 3 commits of each branch
      When I run "changes origin/main --merge-base"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    # The branch point is the newest commit of main itself, so the commit that topic lacks cannot hide a later one.
    @GIT-LIST-001.6
    Scenario: After a merge of the other branch, a clone needs no more of the current branch
      Given a commit that changes "a.txt"
      And a merge of "main"
      And a clone with only the newest 2 commits of each branch
      When I run "changes origin/main --merge-base"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    # On main, the current commit is neither the branch point nor the second commit, so using it for either shows.
    @GIT-LIST-001.7
    Scenario: With the split option and two commits, their branch point is compared with the second
      Given the branch "main" is checked out
      When I run "changes main topic --merge-base"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    @GIT-LIST-001.7
    Scenario: A clone that has the branch point is enough to compare it with the second commit
      Given a clone with only the newest 2 commits of each branch
      When I run "changes origin/main origin/topic --merge-base"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    # The new b.txt has the content of the deleted c.txt, so a command that looks for moves would list one here.
    @GIT-LIST-001.8 @GIT-LIST-002.7
    Scenario: With the current state option, one commit is compared with the current state
      Given the new file "b.txt"
      And an edit of "same.txt"
      When I run "changes main --uncommitted"
      Then it lists these changes:
        | change   | path     |
        | modified | a.txt    |
        | added    | b.txt    |
        | deleted  | c.txt    |
        | modified | same.txt |

    @GIT-LIST-001.8
    Scenario: With the current state option, a committed change that the folder no longer has is left out
      Given "a.txt" in the folder is put back as it is in "main"
      When I run "changes main --uncommitted"
      Then it lists these changes:
        | change  | path  |
        | deleted | c.txt |

    @GIT-LIST-001.9
    Scenario: The current state option alone compares the current commit with the current state
      Given the new file "b.txt"
      And an edit of "same.txt"
      When I run "changes --uncommitted"
      Then it lists these changes:
        | change   | path     |
        | added    | b.txt    |
        | modified | same.txt |

    @GIT-LIST-001.9 @GIT-CLI-001.5
    Scenario: The current state option alone lists nothing when there are no uncommitted changes
      When I run "changes --uncommitted"
      Then it lists no changes

    @GIT-LIST-001.10
    Scenario: With both options, the branch point is compared with the current state
      Given the new file "b.txt"
      And an edit of "same.txt"
      When I run "changes main --merge-base --uncommitted"
      Then it lists these changes:
        | change   | path     |
        | modified | a.txt    |
        | added    | b.txt    |
        | modified | same.txt |

    @GIT-LIST-001.10
    Scenario: With both options, a committed change that the folder no longer has is left out
      Given "a.txt" in the folder is put back as it is in "main"
      When I run "changes main --merge-base --uncommitted"
      Then it lists no changes

    @GIT-LIST-001.10
    Scenario: A clone that has the branch point is enough to compare it with the current state
      Given a clone with only the newest 2 commits of each branch
      When I run "changes origin/main --merge-base --uncommitted"
      Then it lists these changes:
        | change   | path  |
        | modified | a.txt |

    # In every case

    @GIT-LIST-001.11 @GIT-ALL-003.2
    Scenario: Without a branch point it fails
      Given a new branch "separate" without any history is checked out
      And a commit that adds "z.txt"
      When I run "changes main --merge-base"
      Then it fails with the cause "no-shared-history"

    # Each branch merges the other as it was before, so both of the commits before the merges are branch points.
    @GIT-LIST-001.11 @GIT-ALL-003.2
    Scenario Outline: With several branch points it fails: <arguments>
      Given a tag "main-before" at "main"
      And the branch "main" is checked out
      And a merge of "topic"
      And the branch "topic" is checked out
      And a merge of "main-before"
      When I run "changes <arguments>"
      Then it fails with the cause "several-branch-points"

      Examples:
        | arguments                       |
        | main --merge-base               |
        | main topic --merge-base         |
        | main --merge-base --uncommitted |

    @GIT-LIST-001.11 @GIT-ALL-003.2
    Scenario: When a clone has no commit that both branches contain, it fails
      Given a clone with only the newest 1 commit of each branch
      When I run "changes origin/main --merge-base"
      Then it fails with the cause "incomplete-history"

    @GIT-LIST-001.12 @GIT-ALL-003.2
    Scenario: When a clone lacks the parent of the current commit, it fails
      Given a clone with only the newest 1 commit of each branch
      When I run "changes"
      Then it fails with the cause "incomplete-history"

    @GIT-LIST-001.13 @GIT-ALL-003.2
    Scenario Outline: Arguments in conflict fail: <arguments>
      When I run "changes <arguments>"
      Then it fails with the cause "conflicting-arguments"

      Examples:
        | arguments                             |
        | main topic main~1                     |
        | main topic --uncommitted              |
        | main topic --merge-base --uncommitted |
        | --merge-base                          |
        | --merge-base --uncommitted            |

    @GIT-LIST-001.14
    Scenario Outline: Every name of a commit has the same output: <name>
      Given a tag "light" at "main"
      And a tag "annotated" with a message at "main"
      And a branch "same.txt" at "main"
      And the commit "main~1" is checked out
      When I run "changes <name>"
      Then it lists these changes:
        | change  | path  |
        | deleted | c.txt |

      Examples:
        | name      |
        | main      |
        | main~0    |
        | light     |
        | annotated |
        | same.txt  |

    @GIT-LIST-001.14
    Scenario: The full ID of a commit has the same output as its other names
      Given the commit "main~1" is checked out
      When I run "changes" with the full ID of "main"
      Then it lists these changes:
        | change  | path  |
        | deleted | c.txt |

    @GIT-LIST-001.14
    Scenario: The short ID of a commit has the same output as its other names
      Given the commit "main~1" is checked out
      When I run "changes" with the short ID of "main"
      Then it lists these changes:
        | change  | path  |
        | deleted | c.txt |

  Rule: In a repository with little or misleading history

    @GIT-LIST-001.2
    Scenario: Without arguments or uncommitted changes, the first commit shows every file
      Given a new repository
      And a commit that adds "a.txt" and "b.txt"
      When I run "changes"
      Then it lists these changes:
        | change | path  |
        | added  | a.txt |
        | added  | b.txt |

    @GIT-LIST-001.3
    Scenario Outline: Without a current commit, every file is added: <command>
      Given a new repository
      And the new file "a.txt"
      And "a.txt" is staged
      And the new file "b.txt"
      When I run "<command>"
      Then it lists these changes:
        | change | path  |
        | added  | a.txt |
        | added  | b.txt |

      Examples:
        | command               |
        | changes               |
        | changes --uncommitted |

    @GIT-LIST-001.3
    Scenario Outline: Without a current commit or a file, it lists nothing: <command>
      Given a new repository
      When I run "<command>"
      Then it lists no changes

      Examples:
        | command               |
        | changes               |
        | changes --uncommitted |

    # Both branches contain the commit "oldest". They split at a newer one, which the clone lacks.
    @GIT-LIST-001.11 @GIT-ALL-003.2
    Scenario Outline: When a clone shows only an older commit than the branch point, it fails: <arguments>
      Given a new repository
      And a commit that adds "base.txt"
      And a tag "oldest" at "main"
      And a commit that changes "base.txt"
      And a new branch "topic" is checked out
      And a commit that adds "topic.txt"
      And a merge of the older commit "oldest" that changes nothing
      And the branch "main" is checked out
      And a commit that adds "main.txt"
      And a merge of the older commit "oldest" that changes nothing
      And a clone with only the newest 2 commits of each branch
      When I run "changes <arguments>"
      Then it fails with the cause "incomplete-history"

      Examples:
        | arguments                               |
        | origin/topic --merge-base               |
        | origin/topic origin/main --merge-base   |
        | origin/topic --merge-base --uncommitted |

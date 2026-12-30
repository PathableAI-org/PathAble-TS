# Glossary of `@pathableai/git`

The words this package's requirements use. A word that neither this file nor a requirement defines has the meaning Git
gives it.

- **Repository command:** a command of the executable that reports on a repository. A request for the version or for
  help is not one.
- **Changes command:** the repository command that lists which paths changed.
- **Current folder:** the folder that the executable was started in.
- **Output:** what the executable writes as the answer to a request. The message of a failure is not output.
- **Succeed, fail:** a command succeeds if the executable has answered its request, as
  [GIT-CLI-001](requirements/GIT-CLI-001.md) defines, and fails if it has not.
- **Entry:** what a repository holds at a path. An entry has a kind, a content and, if it is a file, a permission to run
  or none.
- **Kind of entry:** a file, a link or a nested repository. The content of a link is the place it points to, and the
  content of a nested repository is the commit it is set to.
- **Nested repository:** a repository, with at least one commit, in a folder of another one that tracks no file inside
  that folder. The outer repository holds one entry for it, at the path of that folder, and none for the files inside.
- **Name of a commit:** any text that Git resolves to exactly one commit, such as a full or shortened commit ID, a tag,
  a branch or `HEAD`. No kind of name is treated differently from another.
- **Current commit:** the commit that `HEAD` names.
- **Current state:** the entries that a commit of everything in the repository's folder would hold.
  [GIT-LIST-002](requirements/GIT-LIST-002.md) says which entries those are.
- **Branch point:** a commit in the history of two commits that is not in the history of another such commit. Two
  commits can have none, one or several. A commit is in its own history.
- **Incomplete history:** the state of a repository that lacks a commit which one of its commits names as a parent, as a
  clone that was limited to the newest commits does.
- **Uncertain branch point:** a branch point that a repository shows for two commits while it lacks a parent of a commit
  that is in the history of either of them and not in the history of that branch point. The missing commit might lead to
  a later branch point. When the repository shows none, any missing parent in the two histories makes it uncertain. A
  branch point that is one of the two commits is never uncertain.
- **File setting, display setting:** the two kinds of Git setting that [GIT-ALL-004](requirements/GIT-ALL-004.md) tells
  apart.

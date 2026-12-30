# Roadmap

What `@pathableai/git` will do. A ticked item is on `main`, and the changelog says which version first has it.

## First release

- [ ] **Run any command:** get text, lines or bytes back, with input, a time limit and the exit codes you allow.
- [ ] **Find things:** the repository root, its Git folder, the commit or tree a name means, where two branches meet, and
      whether one commit contains another.
- [ ] **Read at a commit:** a file's text or bytes, or that it is not there, and every file under a folder with its
      content ID.
- [ ] **List changes:** files added, modified, deleted or changed in type between two commits, since a branch point, or up
      to the working files.
- [ ] **Suggest renames:** which deleted and added files are likely to be one file that moved.
- [ ] **Added lines:** the lines a change adds to a file.
- [ ] **Inspect the checkout:** uncommitted, untracked, ignored, tracked and conflicted files, and a file's content ID.
- [ ] **Snapshot:** the tree or commit your uncommitted work would make, leaving the index, branches and stash alone.
- [ ] **Test support:** a test layer that answers the commands you list, and a temporary repository that removes itself.

## Second release

- [ ] **Temporary checkout:** another commit in its own folder, removed even when your program fails or is interrupted.
- [ ] **Merge analysis:** the commits on the main line since a point, their parents, and the result of a trial merge with
      its conflicts.

## Release not decided

- [ ] **Executable:** ask from a script or a terminal, on Node.js, Bun or Deno, with nothing to install but the package.

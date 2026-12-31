---
"@pathableai/git": patch
---

`pathable-git` now ends with exit status 1 and an `error:` line when it cannot write its whole answer to standard output,
such as to a full disk, instead of succeeding on Node.js and Bun.

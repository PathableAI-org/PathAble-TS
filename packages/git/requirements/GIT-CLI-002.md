---
id: GIT-CLI-002
dependencies:
  - GIT-CLI-001
---

# Output is plain text, or JSON with `--json`

## Description

The executable must accept the option `--json` with every request. A path must be considered to need quotes if it holds
any of the following:

- a character with the Unicode property White_Space, such as a space, a tab or a line break;
- a single quote.

The requirement of each command says what its output holds.

## Rationale

People read lists; scripts need to know where each item ends. In plain text, a name with a space looks like two names,
so it gets quotes. A script that reads plain text line by line receives those quotes as part of the name, and should use
JSON.

## Acceptance criteria

- **GIT-CLI-002.1:** When the executable runs without `--json`, its output is plain text.
- **GIT-CLI-002.2:** When a plain text output is a list, each item starts on a new line, no line holds parts of two
  items, and an empty list has no lines.
- **GIT-CLI-002.3:** When a plain text output holds a path that does not need quotes, the path is unchanged.
- **GIT-CLI-002.4:** When a plain text output holds a path that needs quotes, the path is between single quotes, with
  each single quote in it written as `'\''` and every other character unchanged.
- **GIT-CLI-002.5:** When the executable runs with `--json` and succeeds, its output is one JSON value and nothing else,
  unless help was requested.
- **GIT-CLI-002.6:** When the executable runs with `--json` and reports a failure, the message is one JSON value, also
  when the other arguments are not valid.
- **GIT-CLI-002.7:** When a JSON output holds a path, the path is a string with exactly the characters of the path.
- **GIT-CLI-002.8:** When help is requested, the output is plain text, with or without `--json`.

## Examples

| Path           | Plain text       | JSON               |
| -------------- | ---------------- | ------------------ |
| `src/a.ts`     | `src/a.ts`       | `"src/a.ts"`       |
| `my file.txt`  | `'my file.txt'`  | `"my file.txt"`    |
| `it's.txt`     | `'it'\''s.txt'`  | `"it's.txt"`       |
| `say "hi".txt` | `'say "hi".txt'` | `"say \"hi\".txt"` |

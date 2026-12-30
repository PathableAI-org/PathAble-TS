---
id: GIT-CLI-002
dependencies:
  - GIT-CLI-001
---

# Output is plain text, or JSON with `--json`

## Description

The executable must accept the option `--json` with every request. A character must be considered a control character if
its Unicode general category is Cc, such as a line break, a tab or an escape character. A path must be considered to
need escapes if it holds a control character. A path must be considered to need quotes if it does not need escapes and
holds any of the following:

- a character with the Unicode property White_Space, such as a space;
- a single quote.

The escaped form of a path must be `$'`, the characters of the path and `'`, with these characters replaced:

| Character                   | Written as                                                                 |
| --------------------------- | -------------------------------------------------------------------------- |
| a line break (U+000A)       | `\n`                                                                       |
| a carriage return (U+000D)  | `\r`                                                                       |
| a tab (U+0009)              | `\t`                                                                       |
| any other control character | `\x` and two lowercase hexadecimal digits, for each byte of its UTF-8 form |
| a backslash                 | `\\`                                                                       |
| a single quote              | `\'`                                                                       |

GIT-CLI-002.3, GIT-CLI-002.4 and GIT-CLI-002.5 apply to the output and to the message of a failure, apart from what
Git's own message holds. The requirement of each command says what its output holds.

## Rationale

People read lists; scripts need to know where each item ends. In plain text, a name with a space looks like two names,
so it gets quotes. A control character can clear a terminal or fake text in it, and a repository may come from someone
the reader does not trust, so it is escaped. Bash reads both forms back as the exact path. A script that reads plain
text line by line receives the quotes and escapes as part of the name, and should use JSON.

## Acceptance criteria

- **GIT-CLI-002.1:** When the executable runs without `--json`, its output is plain text.
- **GIT-CLI-002.2:** When a plain text output is a list, each item is on a line of its own, and an empty list has no
  lines.
- **GIT-CLI-002.3:** When plain text holds a path that needs neither quotes nor escapes, the path is unchanged.
- **GIT-CLI-002.4:** When plain text holds a path that needs quotes, the path is between single quotes, with each single
  quote in it written as `'\''` and every other character unchanged.
- **GIT-CLI-002.5:** When plain text holds a path that needs escapes, the path is in its escaped form.
- **GIT-CLI-002.6:** When the executable runs with `--json` and succeeds, its output is one JSON value and nothing else,
  unless help was requested.
- **GIT-CLI-002.7:** When the executable runs with `--json` and reports a failure, the message is one JSON value, also
  when the other arguments are not valid.
- **GIT-CLI-002.8:** When a JSON output holds a path, the path is a string with exactly the characters of the path.
- **GIT-CLI-002.9:** When help is requested, the output is plain text, with or without `--json`.

## Examples

| Path                            | Plain text       | JSON               |
| ------------------------------- | ---------------- | ------------------ |
| `src/a.ts`                      | `src/a.ts`       | `"src/a.ts"`       |
| `my file.txt`                   | `'my file.txt'`  | `"my file.txt"`    |
| `it's.txt`                      | `'it'\''s.txt'`  | `"it's.txt"`       |
| `say "hi".txt`                  | `'say "hi".txt'` | `"say \"hi\".txt"` |
| `a`, a line break, `b`          | `$'a\nb'`        | `"a\nb"`           |
| `a`, an escape character, `[2J` | `$'a\x1b[2J'`    | `"a\u001b[2J"`     |

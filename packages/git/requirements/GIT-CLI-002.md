---
id: GIT-CLI-002
dependencies:
  - GIT-CLI-001
---

# Every answer comes as plain text or as JSON

## Description

The caller is a person at a terminal, or a script that starts the executable. The caller chooses the form of what the
executable writes. A request must be considered to ask for JSON if it holds the option `--json`. Every request may hold
that option.

**Plain text.** When a request does not ask for JSON, its answer is plain text. When such an answer is a list, each item
starts on a new line, no line holds parts of two items, and an empty list has no lines.

A path must be considered to need quotes if it holds any of the following:

- a white space character, which is any character that Unicode gives the property White_Space, such as a space, a tab or
  a line break;
- a single quote.

A path that does not need quotes is written exactly as it is. A path that needs quotes is written as a POSIX shell reads
a quoted word: between single quotes, with each single quote of the path written as `'\''`, and every other character as
it is. A path with a line break therefore takes more than one line.

**JSON.** When a request asks for JSON, its answer is one JSON value, unless the request asks for help. The executable
writes nothing else where scripts read answers. When it does not answer the request, its reason is one JSON value too,
apart from the answers, also when the executable does not understand the rest of the request. A path in JSON is a string
that holds the path exactly, without added quotes. The version is given in JSON when a request for the version asks for
JSON.

When a request asks for help, the help is plain text, also when the request asks for JSON.

What an answer holds, and in which shape its JSON gives it, is left to the requirement for that question.

## Rationale

A person wants a list to read. A script needs to know where each item ends and what belongs to it, and a script that
guesses this from text goes wrong on the first unusual file name. One option that works for every request saves a
script's author from learning a different way for each question.

A name with a space in a plain list looks like two names, and the quotes prevent that. They are characters of the
output, though: a script that reads the list line by line receives them as part of the name, which is why scripts are
served by JSON.

## Acceptance criteria

- **GIT-CLI-002.1:** When a request that does not ask for JSON is answered with a list, each item starts on a new line,
  no line holds parts of two items, and an empty list has no lines.
- **GIT-CLI-002.2:** When a plain text answer holds a path that does not need quotes, the path is written exactly as it
  is.
- **GIT-CLI-002.3:** When a plain text answer holds a path that needs quotes, the path is written between single quotes,
  with each single quote of the path as `'\''` and every other character as it is.
- **GIT-CLI-002.4:** When a request asks for JSON and is answered, a script that reads the answer receives one JSON
  value and nothing else, unless the request asks for help.
- **GIT-CLI-002.5:** When a request asks for JSON and is not answered, the reason is one JSON value, also when the
  executable does not understand the rest of the request.
- **GIT-CLI-002.6:** When a JSON answer holds a path, the path is a string that holds it exactly.
- **GIT-CLI-002.7:** When a request asks for the version and for JSON, the version is given in JSON.
- **GIT-CLI-002.8:** When a request asks for help, the help is plain text, also when the request asks for JSON.
- **GIT-CLI-002.9:** When a request does not ask for JSON, its answer is plain text.

## Examples

| Path           | Plain text       | JSON               |
| -------------- | ---------------- | ------------------ |
| `src/a.ts`     | `src/a.ts`       | `"src/a.ts"`       |
| `é.txt`        | `é.txt`          | `"é.txt"`          |
| `my file.txt`  | `'my file.txt'`  | `"my file.txt"`    |
| `it's.txt`     | `'it'\''s.txt'`  | `"it's.txt"`       |
| `say "hi".txt` | `'say "hi".txt'` | `"say \"hi\".txt"` |

# Package rules

These rules hold for everything under `packages/`.

## Each package is its own project

- A package has its own purpose, consumers, vocabulary, version, changelog and releases. Its `README.md` states the
  purpose and who uses it. Never describe the packages as parts of one product, and never plan or release them together
  because they share this repository.
- A package's own rules for agents go in `packages/<name>/AGENTS.md`, with a `CLAUDE.md` beside it that holds only
  `@AGENTS.md`. They hold the package's hard cases and any rule that this file does not state. Its terms go in
  `packages/<name>/GLOSSARY.md`, once it has terms to define. The same word may mean different things in two packages.
- A package belongs here only when a second project or another team could use it as it is. It names no PathAble product,
  repository, path, client or data. The caller passes those in.
- A package uses another only through its public exports, declared as `"@pathableai/<other>": "workspace:^"`. Never
  import another package's files by path, and never extract shared code into the root. Code that two packages need
  becomes a package only when it meets the rule above; otherwise each keeps its own.
- Before you change a package's public exports, list the packages here that use it, and check them in the same task.

## Public contract

- The contract is what a consumer can import from the package's `exports`, with its types, error tags, service keys and
  documented behaviour, plus its `effect` peer range and its `engines`.
- Export only what a consumer needs. Everything else stays unexported from the entry point.
- A package ships ES modules only. `effect` and `@effect/*` packages are peer dependencies, developed against the
  versions in the `effect` catalog.
- Add a runtime dependency only when the task names it or a person approves it.
- Every export has JSDoc, written with the `pathable-engineering:code-comments` skill.

## Effect

- Use Effect v4 at the version in the `effect` catalog in `pnpm-workspace.yaml`. Look up every API with the
  `effect:effect-lookup` skill first. Never use a v3 pattern from memory.
- Put each capability that touches the outside world in a service, with a live layer and, when consumers need to test
  against it, an exported test layer.
- Give each expected failure a tagged error that names what failed. Decode values from outside the program with a
  Schema.
- A library never runs an effect. The consumer's program does.
- Test with `@effect/vitest` and test layers. Never mock a module that provides an Effect service.

## Requirements and specs

- A package with an executable keeps requirements, in `packages/<name>/requirements/`, one in each file. They say what the
  people and scripts that run it can rely on. [Requirements](planning.md#requirements) in the planning file has the
  rules.
- The accepted requirement comes before the code. Behaviour of the executable is built only once a requirement on `main`
  states it.
- No package keeps requirements for its API. Where there is an executable, the API is designed to meet the executable's
  requirements. The API's own tests state the rest of its contract, or all of it where there is no executable. They say
  each rule in words and cite no requirement. A change to what they assert is a change to the
  [public contract](#public-contract).
- Requirements hold behaviour, in words. Export names, types, error tags and service keys belong to the code, its JSDoc
  and the package's `README.md`.
- Root tooling and a package without an executable keep no requirements.
- No package keeps a spec. Only a person decides to add one: the shared skills decide once for the whole repository
  whether tests protect a spec's claims or the requirements' acceptance criteria, so one package's spec would change that
  for every package.

## A new package

A person approves every new package. Create `packages/<name>/` with:

- `package.json`:

  ```json
  {
    "name": "@pathableai/<name>",
    "version": "0.0.0",
    "description": "What it is for, in one sentence",
    "license": "Unlicense",
    "repository": {
      "type": "git",
      "url": "git+https://github.com/PathableAI-org/PathAble-TS.git",
      "directory": "packages/<name>"
    },
    "type": "module",
    "sideEffects": false,
    "exports": {
      ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" }
    },
    "files": ["dist"],
    "scripts": {
      "build": "tsc -p tsconfig.build.json",
      "typecheck": "tsc --noEmit -p tsconfig.json"
    },
    "peerDependencies": { "effect": "^4.2.0" },
    "devDependencies": {
      "@effect/vitest": "catalog:effect",
      "effect": "catalog:effect",
      "vitest": "catalog:"
    },
    "engines": { "node": ">=24" }
  }
  ```

- `tsconfig.json`:

  ```json
  {
    "extends": "../../tsconfig.base.json",
    "include": ["src/**/*.ts", "tests/**/*.ts"]
  }
  ```

- `tsconfig.build.json`:

  ```json
  {
    "extends": "../../tsconfig.base.json",
    "compilerOptions": {
      "noEmit": false,
      "noEmitOnError": true,
      "declaration": true,
      "rootDir": "src",
      "outDir": "dist",
      "sourceMap": true
    },
    "include": ["src/**/*.ts"]
  }
  ```

- `src/index.ts`, the public exports. Relative imports in `src/` and `tests/` end in `.js`.
- `tests/`, with files named `*.test.ts`.
- `README.md`: what the package is for, who uses it, how to install it and one working example.
- `AGENTS.md`, with its `CLAUDE.md`, holding a `## Hard cases` list: the awkward situations that the
  package's requirements and the tests of its API have to answer.
- `requirements/`, when it has an executable, with the first accepted requirements, before any code that keeps them.
- `LICENSE`, a copy of the root one.

Then add the package to the table in the root `README.md`, add a `minor` changeset for its first release, and create
its `package:<name>` label on GitHub.

# Package rules

These rules hold for everything under `packages/`.

## Each package is its own project

- A package has its own purpose, consumers, vocabulary, version, changelog and releases. Its `README.md` states the
  purpose and who uses it. Never describe the packages as parts of one product, and never plan or release them together
  because they share this repository.
- A package's own rules for agents go in `packages/<name>/AGENTS.md`, with a `CLAUDE.md` beside it that holds only
  `@AGENTS.md`. Add them when the package has a rule that this file does not state. Its terms go in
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

A package keeps no requirements, operations expectations or spec unless its own `AGENTS.md` says that it does. To opt
in, a task enables the `formal-specs` plugin in `.claude/settings.json`, adds the package's sections to
[the planning file](planning.md), and adds the reviewers its files need to the
[orchestration profile](orchestration.yml), each limited to that package's paths.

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
- `LICENSE`, a copy of the root one.

Then add the package to the table in the root `README.md`, add a `minor` changeset for its first release, and create
its `package:<name>` label on GitHub.

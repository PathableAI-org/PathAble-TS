# PathAble-TS

Public domain [Effect](https://effect.website) v4 packages that are useful across PathAble's projects, or to other
teams. The packages can use each other, but they are not parts of one product: each is its own project, with its own
purpose, version, changelog and releases.

## Packages

None yet.

## Setup

You need Node.js at the version in [`.node-version`](.node-version) and [pnpm](https://pnpm.io) at the version in
`package.json`. Then run:

```sh
pnpm install
```

## Commands

Run these from the repository root. They cover the root tooling and every package.

| Command               | What it does                                                                           |
| --------------------- | -------------------------------------------------------------------------------------- |
| `pnpm build`          | Compiles every package into its `dist/`                                                |
| `pnpm typecheck`      | Type-checks with TypeScript 7                                                          |
| `pnpm lint`           | Refuses check suppressions, then runs oxlint with type-aware and Effect rules          |
| `pnpm lint:fix`       | The same, fixing what it can                                                           |
| `pnpm format:check`   | Checks formatting with dprint; `pnpm format:write` formats                             |
| `pnpm test`           | Runs every package's tests; `pnpm test packages/<name>` runs one package's             |
| `pnpm check:unused`   | Reports unused code and dependencies with Fallow                                       |
| `pnpm check:health`   | Reports functions over the complexity limits with Fallow                               |
| `pnpm check:changes`  | Audits the changes on your branch with Fallow                                          |
| `pnpm check:packages` | Packs each public package, checks it, then installs and imports it in an empty project |
| `pnpm changeset`      | Records a change to a published package for its next release                           |

Run `pnpm build` before `pnpm lint` and `pnpm typecheck` when a package uses another package, because they read its
built declarations. The pre-commit hook formats and lints staged files and runs `pnpm check:changes`.

CI runs the same checks on every pull request. `CI result` passes only when all of them pass.

## Adding a package

Create `packages/<name>/` with these files:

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

- `src/index.ts`, the public exports. Relative imports end in `.js`.
- `tests/`, with files named `*.test.ts`.
- `README.md`, which says what the package is for, who uses it and how, and `LICENSE`, a copy of the root one.

A package ships ES modules only. `effect` is a peer dependency, so the consumer's program has one copy of it. To use
another package from this repository, declare it as `"@pathableai/<other>": "workspace:^"`. Then list the package
under [Packages](#packages).

## License

[Unlicense](LICENSE): public domain dedication.

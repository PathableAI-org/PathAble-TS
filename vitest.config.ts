import { quickpickle } from "quickpickle"
import { configDefaults, defineConfig, type Plugin } from "vitest/config"

/**
 * Makes `--changed` pick every test when a package's source changes. The scenarios run the built package, so Vitest
 * finds no import that leads from a scenario to the source. A run without the scenarios' project is not affected.
 */
const rerunOnSourceChange: Plugin = {
  name: "rerun-on-source-change",
  configureVitest: ({ vitest }) => {
    vitest.config.forceRerunTriggers.push("**/packages/*/src/**")
  }
}

/** The values of a choice that this run uses: the first one, unless the variable names another or all of them. */
const chosen = (variable: string, values: readonly [string, ...string[]]): readonly string[] => {
  const choice = process.env[variable] ?? values[0]
  if (choice === "all") return values
  if (!values.includes(choice)) throw new Error(`${variable} is "${choice}", not one of: ${values.join(", ")}, all`)
  return [choice]
}

// `pnpm test:e2e` sets these variables from its options.
const environments = chosen("E2E_RUNTIME", ["node", "bun", "deno"]).flatMap((runtime) =>
  chosen("E2E_MANAGER", ["pnpm", "npm"]).map((manager) => ({ manager, runtime }))
)

/** The tags that skip a scenario in an environment. */
const skipTags = (environment: { readonly manager: string; readonly runtime: string }) => [
  "@skip",
  ...["npm", "deno"].filter((name) => !Object.values(environment).includes(name)).map((name) => `@only-${name}`)
]

/** The test settings of every package. `pnpm test packages/<name>` runs one package's tests. */
export default defineConfig({
  test: {
    environment: "node",
    // A change to one of these files makes `--changed` pick every test.
    forceRerunTriggers: [...configDefaults.forceRerunTriggers, "**/pnpm-lock.yaml", "**/.node-version"],
    globals: false,
    projects: [
      { extends: true, test: { name: "tests", include: ["packages/*/tests/**/*.test.ts"] } },
      ...environments.map((environment) => ({
        extends: "./packages/git/tests/e2e/vitest.config.ts",
        root: "packages/git/tests/e2e",
        // A first step waits until the package is packed and installed.
        plugins: [quickpickle({ skipTags: skipTags(environment), stepTimeout: 180_000 }), rerunOnSourceChange],
        test: {
          name: `git ${environment.runtime} ${environment.manager} scenarios`,
          env: { E2E_MANAGER: environment.manager, E2E_RUNTIME: environment.runtime },
          // The cache does not see the plugin's options, so one environment would get the skipped scenarios of another.
          fsModuleCache: false
        }
      }))
    ]
  }
})

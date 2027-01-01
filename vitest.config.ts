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

/** The test settings of every package. `pnpm test packages/<name>` runs one package's tests. */
export default defineConfig({
  test: {
    environment: "node",
    // A change to one of these files makes `--changed` pick every test.
    forceRerunTriggers: [...configDefaults.forceRerunTriggers, "**/pnpm-lock.yaml", "**/.node-version"],
    globals: false,
    projects: [
      { extends: true, test: { name: "tests", include: ["packages/*/tests/**/*.test.ts"] } },
      {
        extends: true,
        // A first step waits until the package is packed and installed.
        plugins: [quickpickle({ stepTimeout: 180_000 }), rerunOnSourceChange],
        test: {
          name: "git scenarios",
          include: ["packages/git/tests/e2e/*.feature"],
          setupFiles: [
            "packages/git/tests/e2e/world.ts",
            "packages/git/tests/e2e/application-steps.ts",
            "packages/git/tests/e2e/changes-steps.ts"
          ],
          testTimeout: 240_000
        }
      }
    ]
  }
})

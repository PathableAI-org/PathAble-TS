import { quickpickle } from "quickpickle"
import { defineConfig } from "vitest/config"

/** The test settings of every package. `pnpm test packages/<name>` runs one package's tests. */
export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    projects: [
      { extends: true, test: { name: "tests", include: ["packages/*/tests/**/*.test.ts"] } },
      {
        extends: true,
        // A first step waits until the package is packed and installed.
        plugins: [quickpickle({ stepTimeout: 180_000 })],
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

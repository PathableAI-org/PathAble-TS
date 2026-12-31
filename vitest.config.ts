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
        plugins: [quickpickle({ stepTimeout: 30_000 })],
        test: {
          name: "git scenarios",
          include: ["packages/git/tests/e2e/*.feature"],
          setupFiles: ["packages/git/tests/e2e/steps.ts"],
          testTimeout: 60_000
        }
      }
    ]
  }
})

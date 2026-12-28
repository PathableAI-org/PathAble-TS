import { defineConfig } from "vitest/config"

/** The test settings of every package. `pnpm test packages/<name>` runs one package's tests. */
export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["packages/*/tests/**/*.test.ts"]
  }
})

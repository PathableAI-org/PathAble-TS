import { defineProject } from "vitest/config"

/** What the scenarios' projects share. The `vitest.config.ts` at the root makes one for each environment. */
export default defineProject({
  test: {
    include: ["*.feature"],
    setupFiles: ["./world.ts", "./application-steps.ts", "./changes-steps.ts"],
    testTimeout: 240_000
  }
})

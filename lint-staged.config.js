export default {
  "!(pnpm-lock).{json,jsonc,md,yaml,yml}": "dprint fmt",
  "*.{js,mjs,cjs,ts,mts,cts}": [
    "node scripts/check-suppressions.ts",
    "effect-tsgo oxlint --type-aware --fix",
    "dprint fmt"
  ]
}

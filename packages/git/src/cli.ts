#!/usr/bin/env node
import { layer, name, runMain } from "#runtime"
import manifest from "@pathableai/git/package.json" with { type: "json" }
import { main } from "./internal/cli/main.js"

// `main` has already told the caller about every failure, and `runMain` would report it on standard output.
runMain(main({ layer, name, version: manifest.version }), { disableErrorReporting: true })

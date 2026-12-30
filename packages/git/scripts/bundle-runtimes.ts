/**
 * Bundles the executable's code for each runtime into `dist/`, after `tsc` has built the rest:
 *
 *   node scripts/bundle-runtimes.ts
 *
 * With the code of Effect's platform packages in the bundles, an application does not install those packages, nor the
 * Redis client and JSR packages that they need, which can make an installation fail. The licences of the bundled packages
 * go in a file beside the bundles.
 */
import { build } from "esbuild"
import { readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")

const bundle = (runtime: string, condition: string) =>
  build({
    absWorkingDir: root,
    allowOverwrite: true,
    bundle: true,
    conditions: [condition],
    entryPoints: [`src/runtime-${runtime}.ts`],
    // The application's own copy, which the rest of the executable uses too.
    external: ["effect", "effect/*"],
    format: "esm",
    logLevel: "warning",
    metafile: true,
    outfile: `dist/runtime-${runtime}.js`,
    platform: "node"
  })

const bundles = await Promise.all([bundle("node", "node"), bundle("bun", "bun"), bundle("deno", "deno")])

/** Every file that has code in a bundle, relative to the package's folder. */
const bundledFiles = [
  ...new Set(
    bundles
      .flatMap(({ metafile }) => Object.values(metafile.outputs))
      .flatMap(({ inputs }) => Object.entries(inputs))
      .filter(([, { bytesInOutput }]) => bytesInOutput > 0)
      .map(([path]) => path)
  )
]

/** The folder of each package that has code in a bundle. */
const packageFolders = new Set(
  bundledFiles.flatMap((path) => /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+/.exec(path)?.[0] ?? [])
)

/** Notices in comments of the bundled files. Some name authors that their package's `LICENSE` does not. */
const fileNotices = new Set(
  bundledFiles.flatMap((path) =>
    readFileSync(resolve(root, path), "utf8").match(/^\/\/ (?:Copyright|Ported from) .*$/gm) ?? []
  )
)

/** The bundled packages under each licence text, since several share one. Fails when a package has no `LICENSE`. */
const packagesByLicence = new Map<string, string[]>()
for (const folder of [...packageFolders].sort()) {
  const licence = readFileSync(resolve(root, folder, "LICENSE"), "utf8").trim()
  const { name, version } = JSON.parse(readFileSync(resolve(root, folder, "package.json"), "utf8")) as {
    readonly name: string
    readonly version: string
  }
  packagesByLicence.set(licence, [...packagesByLicence.get(licence) ?? [], `${name}@${version}`])
}

writeFileSync(
  resolve(root, "dist/THIRD-PARTY-LICENSES.txt"),
  [
    ...[...packagesByLicence].map(([licence, packages]) =>
      `The runtime-*.js files contain code from ${packages.join(", ")}:\n\n${licence}\n`
    ),
    `Some of that code also carries these notices:\n\n${[...fileNotices].sort().join("\n")}\n`
  ].join("\n---\n\n")
)

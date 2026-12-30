/**
 * `pathable-packages`, the local oxlint JS plugin that keeps a package's relative imports inside its own folder
 * (.agents/package-rules.md#each-package-is-its-own-project). It compares paths and never looks for the imported file,
 * because an import ends in `.js` where the source is a `.ts` file, which a rule that resolves the file would skip.
 */
import { dirname, relative, resolve, sep } from "node:path"

const root = resolve(import.meta.dirname, "..")

/** The folder of the package that holds a file, or `undefined` for a file outside `packages/`. */
const packageFolder = (file) => {
  const [parent, name, ...rest] = relative(root, file).split(sep)
  return parent === "packages" && rest.length > 0 ? resolve(root, parent, name) : undefined
}

const noOutsideImports = {
  create(context) {
    const folder = packageFolder(context.filename)
    if (folder === undefined) return {}
    const check = ({ source }) => {
      if (typeof source?.value !== "string" || !/^\.\.?(\/|$)/.test(source.value)) return
      const imported = resolve(dirname(context.filename), source.value)
      if (imported === folder || imported.startsWith(folder + sep)) return
      context.report({ messageId: "outside", node: source })
    }
    return {
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
      TSImportType: check
    }
  },
  meta: {
    docs: { description: "Refuse a relative import that leaves the package's folder." },
    messages: {
      outside:
        "A package must not import a file outside its own folder. Use another package through its public exports, and keep shared code out of the root."
    },
    schema: [],
    type: "problem"
  }
}

export default {
  meta: { name: "pathable-packages" },
  rules: { "no-outside-imports": noOutsideImports }
}

/**
 * `pathable-effect`, the local oxlint JS plugin for Effect conventions that no built-in rule covers.
 * Identifiers are the class name, so `catchTag("X")` reads the same as the class. A service's key may also carry its
 * package's name, because Effect finds services by key alone, and two libraries may each have a service of one name.
 */
import { relative, resolve, sep } from "node:path"

const root = resolve(import.meta.dirname, "..")

/** What may identify a class: its name or, for a service in a package, also its name after the package's. */
const accepted = (file, factory, className) => {
  const [parent, name, ...rest] = relative(root, file).split(sep)
  const isPackageService = factory === "Service" && parent === "packages" && rest.length > 0
  return isPackageService ? [className, `@pathableai/${name}/${className}`] : [className]
}

/**
 * Classes whose factory's first argument is a runtime identifier: `_tag` for errors, the key for services.
 * Matches `class X extends Schema.TaggedError<X>()("X", fields)` and `class X extends Context.Service<X, S>()("X")`.
 */
const identifiedClass = [
  "[id]",
  "[superClass.callee.callee.object.name=/^(Schema|Context)$/]",
  "[superClass.callee.callee.property.name=/^(TaggedError|TaggedClass|Service)$/]"
].join("")

const identifierMatchesClass = {
  create(context) {
    const check = (node) => {
      const [identifier] = node.superClass.arguments
      const callee = node.superClass.callee.callee
      const className = node.id.name
      if (accepted(context.filename, callee.property.name, className).includes(identifier?.value)) return
      context.report({
        data: { className, factory: `${callee.object.name}.${callee.property.name}` },
        messageId: "mismatch",
        node: identifier ?? node.superClass
      })
    }
    return { [`ClassDeclaration${identifiedClass}`]: check, [`ClassExpression${identifiedClass}`]: check }
  },
  meta: {
    docs: {
      description:
        "Require Effect tags and service keys to be the class name, after the package's name in a key if wanted."
    },
    messages: {
      mismatch:
        "{{factory}} identifier must be the string literal \"{{className}}\". Only a service key may put its own package's name before it, as in \"@pathableai/<package>/{{className}}\"."
    },
    schema: [],
    type: "problem"
  }
}

export default {
  meta: { name: "pathable-effect" },
  rules: { "identifier-matches-class": identifierMatchesClass }
}

import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import type { GitFailed } from "../../src/errors.js"
import { here, run, runWith, script } from "./setup.js"

/** Text made of what a shell or Git could read as more than plain text, so that a changed argument shows. */
const anyArgument = Arbitrary.map(
  Arbitrary.array(
    Arbitrary.schema(
      Schema.Literals(["", "a", " ", "\n", "'", "\"", "\\", "$HOME", "`", "*", ";", "&", "|", "\t", "-", "é"])
    )
  ),
  (parts) => parts.join("")
)
const anyBytes = Arbitrary.map(
  Arbitrary.array(Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 255 })))),
  (bytes) => Uint8Array.from(bytes)
)
const anyExitCode = Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 255 })))

/** More than a pipe holds, so that whoever writes it has to wait for a reader. */
const large = 1024 * 1024

describe("git.run gives Git its arguments", () => {
  it.effect.prop(
    "unchanged and in order, after those of the command setting, and through no shell",
    { args: Arbitrary.array(anyArgument) },
    ({ args }) =>
      Effect.gen(function*() {
        const quoted = args.map((arg) => ` '${arg.replaceAll("'", "'\\''")}'`).join("")
        const command = ["git", "-c", "alias.quote=rev-parse --sq-quote"] as const
        const { text } = yield* runWith({ command }, ["quote", "--", ...args])
        expect(text).toBe(` '--'${quoted}\n`)
      }),
    { fails: true }
  )
})

describe("git.run gives Git its input", () => {
  it.effect.prop(
    "byte for byte, and then closes it",
    { stdin: anyBytes },
    ({ stdin }) =>
      Effect.gen(function*() {
        const { stdout } = yield* run(script("cat"), { stdin })
        expect([...stdout]).toStrictEqual([...stdin])
      }),
    { fails: true }
  )

  it.effect.prop(
    "as UTF-8 when it is text",
    { stdin: Schema.String },
    ({ stdin }) =>
      Effect.gen(function*() {
        const { stdout } = yield* run(script("cat"), { stdin })
        expect([...stdout]).toStrictEqual([...Buffer.from(stdin)])
      }),
    { fails: true }
  )

  it.effect.fails("as nothing, without waiting for any, when there is none", () =>
    Effect.gen(function*() {
      expect((yield* run(script("cat"))).text).toBe("")
    }))

  it.effect.fails("and succeeds when Git ends without reading it", () =>
    Effect.gen(function*() {
      const { text } = yield* run(script("echo done"), { stdin: new Uint8Array(large) })
      expect(text).toBe("done\n")
    }))
})

describe("git.run returns", () => {
  it.effect.each([
    { bytes: [0x63, 0x61, 0x66, 0xc3, 0xa9], kind: "valid UTF-8", text: "café" },
    { bytes: [0xef, 0xbb, 0xbf, 0x61], kind: "a byte order mark, which stays", text: "\u{feff}a" },
    { bytes: [0x61, 0xff, 0x62], kind: "bytes that are not UTF-8", text: "a\u{fffd}b" }
  ])("as text the output read as UTF-8: $kind", ({ bytes, text }) =>
    Effect.gen(function*() {
      const output = yield* run(script("cat"), { stdin: Uint8Array.from(bytes) })
      expect(output.text).toBe(text)
    }), { fails: true })

  it.effect.fails("what Git wrote to standard error, also when it succeeds", () =>
    Effect.gen(function*() {
      const { stderr, text } = yield* run(script("echo answer; echo message >&2"))
      expect({ stderr, text }).toStrictEqual({ stderr: "message\n", text: "answer\n" })
    }))

  it.effect.fails("much standard error as the same text", () =>
    Effect.gen(function*() {
      // The mark takes three bytes, which makes the pieces that Git writes end in the middle of a character.
      const stdin = `\u{feff}${"é".repeat(large)}`
      const { stderr } = yield* run(script("cat >&2"), { stdin })
      expect(stderr === stdin).toBe(true)
    }))

  it.effect.each([
    { first: "standard output", text: `head -c ${String(large)} /dev/zero; head -c ${String(large)} /dev/zero >&2` },
    { first: "standard error", text: `head -c ${String(large)} /dev/zero >&2; head -c ${String(large)} /dev/zero` }
  ])("much output on both, when Git writes all of $first first", ({ text }) =>
    Effect.gen(function*() {
      const { stderr, stdout } = yield* run(script(text))
      expect([stdout.length, stderr.length]).toStrictEqual([large, large])
    }), { fails: true })

  it.effect.fails("much output as the same text, while it still gives Git much input", () =>
    Effect.gen(function*() {
      // The first letter makes the pieces that Git writes end in the middle of a character.
      const stdin = `a${"é".repeat(large)}`
      const { text } = yield* run(script("cat"), { stdin })
      expect(text === stdin).toBe(true)
    }))
})

describe("git.run and the exit code", () => {
  const ending = (exitCode: number) => script(`echo message >&2; exit ${String(exitCode)}`)

  it.effect.prop(
    "succeeds with one that is accepted, and fails with GitFailed for any other",
    { accepted: Arbitrary.array(anyExitCode), exitCode: anyExitCode, include: Schema.Boolean },
    ({ accepted, exitCode, include }) =>
      Effect.gen(function*() {
        const exitCodes = include ? [...accepted, exitCode] : accepted.filter((code) => code !== exitCode)
        const args = ending(exitCode)
        // The failure holds the caller's own arguments, without those of the command setting.
        const command = ["git", "-c", "example.key=value"] as const
        const seen = yield* runWith({ command, folder: here }, args, { exitCodes }).pipe(
          Effect.map((output) => ({ accepted: output.exitCode })),
          Effect.catch((error) => Effect.succeed(error.reason))
        )
        const failed = { _tag: "GitFailed", args, exitCode, stderr: "message\n" } satisfies Partial<GitFailed>
        expect(seen).toMatchObject(include ? { accepted: exitCode } : failed)
      }),
    { fails: true }
  )

  // Chosen by hand, because arbitrary codes meet these cases seldom.
  it.effect.each([
    { exitCode: 0, exitCodes: [1], state: "only 1 is accepted" },
    { exitCode: 0, exitCodes: [], state: "no code is accepted" },
    { exitCode: 129, exitCodes: undefined, state: "no accepted codes are named" }
  ])("fails with $exitCode when $state", ({ exitCode, exitCodes }) =>
    Effect.gen(function*() {
      const { reason } = yield* Effect.flip(run(ending(exitCode), { exitCodes }))
      expect(reason).toMatchObject({ _tag: "GitFailed", exitCode })
    }), { fails: true })

  it.effect.prop(
    "accepts only 0 by default",
    { exitCode: anyExitCode },
    ({ exitCode }) =>
      Effect.gen(function*() {
        const succeeded = yield* run(ending(exitCode)).pipe(
          Effect.as(true),
          Effect.catchReason("GitError", "GitFailed", () => Effect.succeed(false))
        )
        expect(succeeded).toBe(exitCode === 0)
      }),
    { fails: true }
  )
})

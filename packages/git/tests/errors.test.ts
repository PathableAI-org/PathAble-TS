import { describe, expect, it } from "@effect/vitest"
import { GitError, GitNotStarted } from "../src/errors.js"

describe("GitError", () => {
  it("has its reason as its cause", () => {
    const reason = new GitNotStarted({ cause: new Error("ENOENT"), program: "git" })
    expect(new GitError({ method: "run", reason }).cause).toBe(reason)
  })
})

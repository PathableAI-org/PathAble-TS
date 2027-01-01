import { describe, expect, it } from "@effect/vitest"
import { Duration } from "effect"
import { GitError, GitFailed, GitNotStarted, GitTimedOut, RepositoryNotFound } from "../src/index.js"

describe("GitError", () => {
  it("has its reason as its cause", () => {
    const reason = new GitNotStarted({ cause: new Error("ENOENT"), program: "git" })
    expect(new GitError({ method: "run", reason }).cause).toBe(reason)
  })

  // The arguments can hold a password, and messages end up in logs.
  const args = ["fetch", "https://someone:password@example.com"]

  it.each([
    {
      message: "No Git repository found at /work/app",
      reason: new RepositoryNotFound({ folder: "/work/app" })
    },
    {
      message: "Could not start docker",
      reason: new GitNotStarted({ cause: new Error("ENOENT"), program: "docker" })
    },
    {
      message: "Git did not finish within 30s",
      reason: new GitTimedOut({ timeout: Duration.seconds(30) })
    },
    {
      message: "Git failed with exit code 128: fatal: bad revision 'mian'",
      reason: new GitFailed({ args, exitCode: 128, stderr: "fatal: bad revision 'mian'\n" })
    },
    {
      message: "Git failed with exit code 1",
      reason: new GitFailed({ args, exitCode: 1, stderr: "" })
    },
    {
      message: "Git stopped before it finished: a warning",
      reason: new GitFailed({ args, cause: new Error("SIGKILL"), stderr: "a warning\n" })
    }
  ])("has the message of its reason: $message", ({ message, reason }) => {
    expect(new GitError({ method: "run", reason }).message).toBe(message)
  })
})

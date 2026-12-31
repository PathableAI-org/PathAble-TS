import { Schema } from "effect"

/** The folder does not exist, or Git finds no repository from it. */
export class RepositoryNotFound extends Schema.TaggedError<RepositoryNotFound>()("RepositoryNotFound", {
  /** The folder that Git was to start in, as an absolute path when it is the current one. */
  folder: Schema.String
}) {}

/** The folder exists, and the Git program does not start. */
export class GitNotStarted extends Schema.TaggedError<GitNotStarted>()("GitNotStarted", {
  /** The program, without its arguments. */
  program: Schema.String,
  /** Why it did not start. */
  cause: Schema.optional(Schema.Defect())
}) {}

/** The time limit passed, and Git was stopped. */
export class GitTimedOut extends Schema.TaggedError<GitTimedOut>()("GitTimedOut", {
  /** The time limit. */
  timeout: Schema.Duration
}) {}

/** Git ran and failed, in a way that no other reason describes. */
export class GitFailed extends Schema.TaggedError<GitFailed>()("GitFailed", {
  /** The arguments that the caller gave, without those of the Git program setting. */
  args: Schema.Array(Schema.String),
  /** Left out when there is none, such as when something else ended the process. */
  exitCode: Schema.optional(Schema.Int),
  /** What Git wrote to standard error. */
  stderr: Schema.String,
  /** The underlying error, when it was not Git that reported the failure. */
  cause: Schema.optional(Schema.Defect())
}) {}

/** Why a method of the `Git` service failed. */
const GitErrorReason = Schema.Union([RepositoryNotFound, GitNotStarted, GitTimedOut, GitFailed])

/** The one error of every method of the `Git` service. Handle one of its reasons with `Effect.catchReason`. */
export class GitError extends Schema.TaggedError<GitError>()("GitError", {
  /** The name of the method that failed, such as `run`. */
  method: Schema.String,
  /** What went wrong. */
  reason: GitErrorReason
}) {
  /** The reason again, so that a log shows it. */
  override readonly cause = this.reason

  /** The message of the reason. */
  override get message(): string {
    return this.reason.message
  }
}

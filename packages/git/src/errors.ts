import { Duration, Schema } from "effect"

/** The folder does not exist, or Git finds no repository from it. */
export class RepositoryNotFound extends Schema.TaggedError<RepositoryNotFound>()("RepositoryNotFound", {
  /** The folder that Git was to start in, as an absolute path when it is the current one. */
  folder: Schema.String
}) {
  override get message(): string {
    return `No Git repository found at ${this.folder}`
  }
}

/** The folder exists, and the Git program does not start. */
export class GitNotStarted extends Schema.TaggedError<GitNotStarted>()("GitNotStarted", {
  /** The program, without its arguments. */
  program: Schema.String,
  /** Why it did not start. */
  cause: Schema.Defect()
}) {
  override get message(): string {
    return `Could not start ${this.program}`
  }
}

/** The time limit passed, and Git was stopped. */
export class GitTimedOut extends Schema.TaggedError<GitTimedOut>()("GitTimedOut", {
  /** The time limit. */
  timeout: Schema.Duration
}) {
  override get message(): string {
    return `Git did not finish within ${Duration.format(this.timeout)}`
  }
}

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
}) {
  override get message(): string {
    const how = this.exitCode === undefined
      ? "stopped before it finished"
      : `failed with exit code ${String(this.exitCode)}`
    const said = this.stderr.trim()
    return said === "" ? `Git ${how}` : `Git ${how}: ${said}`
  }
}

/** The name of a commit, or `HEAD`, does not lead to exactly one commit. */
export class CommitNotFound extends Schema.TaggedError<CommitNotFound>()("CommitNotFound", {
  /** The name as the caller wrote it, or `HEAD`. */
  name: Schema.String
}) {}

/** The method needs a branch point, and the two commits have none. */
export class NoSharedHistory extends Schema.TaggedError<NoSharedHistory>()("NoSharedHistory", {
  /** The full IDs of the two commits, the one compared from first. */
  commits: Schema.Tuple([Schema.String, Schema.String])
}) {}

/** The method needs one branch point, and the two commits have several. */
export class SeveralBranchPoints extends Schema.TaggedError<SeveralBranchPoints>()("SeveralBranchPoints", {
  /** The full IDs of the two commits, the one compared from first. */
  commits: Schema.Tuple([Schema.String, Schema.String]),
  /** The full IDs of the branch points, in no particular order. */
  branchPoints: Schema.Array(Schema.String)
}) {}

/** The repository lacks a commit that the answer depends on, as a clone of only the newest commits does. */
export class IncompleteHistory extends Schema.TaggedError<IncompleteHistory>()("IncompleteHistory", {}) {}

/** The repository lacks a folder or a file that the answer depends on, as a partial clone does. */
export class MissingContents extends Schema.TaggedError<MissingContents>()("MissingContents", {}) {}

/** A path in the answer is not valid UTF-8. */
export class UnreadableName extends Schema.TaggedError<UnreadableName>()("UnreadableName", {
  /** A readable form of the path. */
  path: Schema.String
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

  /** The message of the reason. It adds none of the arguments, but what Git wrote can repeat one. */
  override get message(): string {
    return this.reason.message
  }
}

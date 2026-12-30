# Claims without a test

## Pending

Parts of criteria whose code is not built and that have no test yet. Tests that wait for their code are marked `.fails`
instead.

| Criterion     | Part without a test                                                                | Waits for                             |
| ------------- | ---------------------------------------------------------------------------------- | ------------------------------------- |
| GIT-CLI-001.5 | An answer of "no", or that nothing was found, ends with exit status zero           | The first question about a repository |
| GIT-CLI-001.6 | A request about a folder that is in no repository ends with a non-zero exit status | The first question about a repository |
| GIT-CLI-001.7 | The reason for that failure, and for a missing `git`                               | The first question about a repository |

## Accepted gaps

None.

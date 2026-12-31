# Claims without a test

## Pending

Parts of criteria whose code is not built and that have no test yet. Tests that wait for their code are marked `.fails`
instead.

| Criterion                                                                                                                                                                                                                           | Part without a test                                                          | Waits for                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- |
| GIT-CLI-001.5                                                                                                                                                                                                                       | An answer of "no", or that nothing was found, ends with exit status zero     | The first repository command       |
| GIT-CLI-001.6                                                                                                                                                                                                                       | A request for which Git finds no repository ends with a non-zero exit status | The first repository command       |
| GIT-CLI-001.7                                                                                                                                                                                                                       | The reason for that failure, and for a missing `git`                         | The first repository command       |
| GIT-ALL-001.1, GIT-ALL-001.2, GIT-ALL-001.3, GIT-ALL-001.4, GIT-ALL-001.5, GIT-ALL-001.6, GIT-ALL-001.7, GIT-ALL-001.8, GIT-ALL-001.9, GIT-ALL-001.10                                                                               | All of it                                                                    | The first repository command       |
| GIT-ALL-002.1, GIT-ALL-002.2, GIT-ALL-002.3                                                                                                                                                                                         | All of it                                                                    | The first repository command       |
| GIT-ALL-003.1, GIT-ALL-003.3, GIT-ALL-003.4, GIT-ALL-003.5                                                                                                                                                                          | All of it                                                                    | The first repository command       |
| GIT-ALL-003.2                                                                                                                                                                                                                       | The detail, and the causes that no test of GIT-LIST-001 expects              | The first repository command       |
| GIT-ALL-004.1, GIT-ALL-004.2                                                                                                                                                                                                        | All of it                                                                    | The first repository command       |
| GIT-CLI-002.1, GIT-CLI-002.2, GIT-CLI-002.3, GIT-CLI-002.4, GIT-CLI-002.5, GIT-CLI-002.6, GIT-CLI-002.7, GIT-CLI-002.8, GIT-CLI-002.9                                                                                               | All of it                                                                    | The JSON option and the first list |
| GIT-LIST-002.1, GIT-LIST-002.2, GIT-LIST-002.3, GIT-LIST-002.4, GIT-LIST-002.5, GIT-LIST-002.6, GIT-LIST-002.7, GIT-LIST-002.8, GIT-LIST-002.9, GIT-LIST-002.10, GIT-LIST-002.11, GIT-LIST-002.12, GIT-LIST-002.13, GIT-LIST-002.14 | All of it                                                                    | The changes command                |
| GIT-CLI-001.6, GIT-CLI-001.7                                                                                                                                                                                                        | An answer that cannot be written whole                                       | The answer of the version command  |

## Accepted gaps

None.

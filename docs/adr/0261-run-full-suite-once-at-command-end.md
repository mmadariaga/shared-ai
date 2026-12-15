# ADR 0261: Run the full suite once, at the end of each SAI command

<!-- adr-index: reverses 0233 -->

## Status

Accepted.

Reverses [ADR 0233](./0233-sai-commands-run-indicated-and-related-tests-ci-owns-the-full-suite.md) for the routine full-suite placement.

## Context

ADR 0233 kept the full suite out of the SAI commands: they ran the indicated and related tests, and the routine full-suite run belonged to CI. In an analyzed `/sai-build` run on a large project, an untrusted selection (a graph false negative from mediator dispatch or generated migrations) ran the full suite three times in the middle of the build, about 83 minutes of a 3 h 15 min run. Several background runs reported only an exit code, so their results could not be verified.

## Decision

The full suite runs once per build, in the final verification on the final tree. The final verification of `/sai-build` runs it unless the tree equals the tree of an earlier green full-suite run of the same run. `/sai-deep-review` runs it in its final verification only when it changed a production file, and `/sai-direct-build` runs it at its final step. Correction rounds of the final verification rerun the failed tests and the tests related to each correction, not the full suite.

Earlier test runs of a build never run the full suite. An untrusted selection inside a build runs the degraded set: the indicated tests, the regression guards, the whole-solution compile, and the related tests of the files the selection resolved. The implement segment's Close runs no tests. Each executor report of a test run states the exit code, the summary line or that it is missing, and the failing tests.

## Alternatives Considered

- **Leave the full suite to CI entirely.** Rejected: the user wants one full suite at the end of a build, so a regression is caught before the commit.
- **Keep the full suite at the implement Close and drop the final verification run.** Rejected: the final verification is the only run after the expert stage's changes.
- **Run related tests only below a size threshold.** Rejected: related tests always run in each step.

## Consequences

- A regression introduced in an early step is found only at the final verification, after several step commits.
- A correction of the final verification that breaks an unrelated test is not detected by the build; CI finds it.
- Graph false negatives cost the degraded set mid-build instead of a full suite, and the final full suite covers what they hide.
- `sai/policies/test-execution.md` is the single source of these rules; the cards name only where they run their final verification.

## Provenance

Change `single-final-full-suite-in-build`, decision "Run the full suite once, at the end of /sai-build".

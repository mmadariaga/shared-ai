# ADR 0263: /sai-merge runs a full suite only after a production or build conflict

<!-- adr-index: amends 0261 -->

## Status

Accepted.

Amends [ADR 0261](./0261-run-full-suite-once-at-command-end.md), whose Decision names `/sai-build`, `/sai-deep-review`, and Direct Build but not `/sai-merge`.

## Context

ADR 0233 kept every routine full-suite run out of the SAI commands, `/sai-merge` included: a merge ran the tests related to the files it integrated, and CI ran the full suite. ADR 0261 reversed 0233 for the build commands only. `/sai-merge` was left on the old rule, although a wrong resolution of a conflict in production code, or in a build or dependency file, can break code that no related test reaches.

## Decision

`/sai-merge` verifies the final tree once. The test set is the tests related to the conflicted files and to the files the final-tree review or a test correction changed, not every integrated file; a merge with no conflict and no correction runs no test. After that set has run, `test-select.js classify` sorts the conflicted files into `production`, `build`, `test`, and `other`, and the strongest class decides: a `production` or `build` conflict adds one full-suite run on the final tree, and any other conflict adds none. The full suite follows `sai/policies/test-execution.md` § Final verification, with its tree-hash skip recorded as `full_suite_tree` in `merge-run@1`.

## Alternatives Considered

| Option | Pro | Con |
|---|---|---|
| Full suite only after a production or build conflict (chosen) | Covers the resolutions most likely to break unrelated code; clean merges stay cheap | A conflict classified `test` or `other` can still hide a break that CI finds |
| Full suite after every merge | Strongest local check | Pays a full suite for merges with no conflict or only documentation conflicts |
| Keep the 0233 rule for merges | No extra run time | A wrong production resolution is found only in CI |

## Consequences

- A merge whose conflicts touch production code or a build or dependency file costs one full suite.
- The class list of `classify` is closed; a build file outside it counts as production code unless its type is never code.
- `sai/policies/test-execution.md` stays the single source of how the full suite runs; `sai/commands/merge/coordinator.md` names only when it runs.

## Provenance

Change `direct-build-runs-full-suite` (commit a9873e97), recorded after a branch review found that ADR 0261 did not cover `/sai-merge`.

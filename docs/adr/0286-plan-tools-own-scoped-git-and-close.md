# ADR 0286: Plan tools own scoped Git and closure

<!-- adr-index: refs 0283, 0281 -->

## Status

Accepted. Complements ADR 0283 and preserves interrupted-run recovery per ADR 0281.

## Context

Prompt-driven staging and closing required the coordinator to reconstruct path eligibility, temporary commit ownership and directory permissions. A second expert checkpoint obscured the comparison base. Runs without an expert paid for temporary history even when the verified result could be committed directly.

## Decision

The Plan Git helper records the run baseline, limits the local write set, and checks for out-of-scope edits at each expert intervention. Expert-enabled runs take at most one new temporary checkpoint; later passes and reconciliation use that baseline. A verified plan with no temporary history commits directly. A verified plan with temporary history consolidates only commits proven run-owned against the original base.

`sai-state plan-close` pairs with `plan-open`. Closure uses the owning worktree and run identity, preserves pending escalation and retains diagnostic directories on stop, except for a fresh pre-dispatch document rejection. Import releases use independent proof of ownership and can run before a Plan session exists.

## Alternatives Considered

- Retain prose staging and cleanup: each coordinator would exercise the same ownership checks manually.
- Always checkpoint and squash: unnecessary mutation for the direct commit path.

## Consequences

The coordinator retains the outcome decision and exact-target publication gate. Helpers have no remote operations; ownership failures preserve unrelated work and surface in the report.

`plan-git.js --help` carries the helper's contract: what each sub-command does and the closed verdict table with each verdict's exit code and the caller's action, kept in step with the implementation by a test. Cards point to that help instead of restating verdicts. `snapshot` and `scope` bound every worker intervention that edits plan tests, the plan RED of the design segment as well as the expert, so the RED's modified-test check classifies its delta with the same baseline protection.

## Provenance

Change `plan-run-and-close`, decisions 3.2.1, 3.2.4, 3.2.7 and 3.3.3. Consequences amended by change `plan-run-and-close-review`, decisions R3.16 and R3.22.

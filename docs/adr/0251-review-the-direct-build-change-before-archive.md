# ADR 0251: Review the Direct Build change before archive

<!-- adr-index: supersedes 0246 -->

## Status

Accepted. Supersedes ADR 0246 (Direct Build runs the expert review at `step-2c`, over the production code alone, and only an `auto` answer runs it). ADR 0246 is not edited, because existing records are never edited in place.

## Context

Direct Build placed its expert review at `step-2c`, after the suite gate and before the backfill. At that point only production files exist: `proposal.md` and `specs/` are written later by the backfill, so the review could not see or correct the change artifacts. The route also ignored `expertReview.build: ask`: only `auto` ran the review, and a configured `ask` skipped it. And because the review's corrections landed in the same unchecked working tree as the implementation, its changes were indistinguishable from the implementation's own.

## Decision

The review runs at `step-6c`, after the backfill execution and before the archive preparation. Its product is the production files of the first-seen changed-path union, with test files and every path of the dirty git state the run did not change excluded, plus the on-disk change artifacts `proposal.md`, `specs/**/*.md`, and `.openspec.yaml`; on the no-specs route the product is the code alone, because the deterministic drafts stay in the transfer directory.

All three answers are honored: `no` skips the checkpoint, `auto` runs it and decides each finding, and `ask` runs it and asks one reconciliation question before keeping corrections. Neither Direct Build entry asks a Start question, and an unresolved answer is `no`.

The cycle uses `review-delta.js` snapshot and delta, so the review's changes are separated from the implementation's without moving HEAD. A finding that touches code and artifacts carries all its paths and is decided as a block, and a finding that needs a new test is reported without correction. Discarded corrections are restored from the before-snapshot, kept paths join the changed-path union before the archive plan, and after kept corrections the tests selected for the corrected paths run and, when an artifact changed, `openspec validate`, `check-delta-headers.js`, and the archive plan pre-check run on the on-disk files. Any failing check or new test failure reverts the whole review and the route continues as after `no`. The checkpoint creates no commit: its kept corrections enter the archive commit.

## Alternatives Considered

- **Keep `step-2c` and add a review before archive.** Rejected because it creates three reviews and doubles the cost.
- **Move the review into the archive step at `step-7a`.** Rejected because it moves the `archive` checkpoint and the route projection for no behavior gain.
- **Review only code at the end.** Rejected because the backfilled specs could drift from corrected code.
- **Separate the review's changes with a temporary commit.** Rejected because it moves HEAD, adds a third local commit outside the two-commit grant, and needs an undo; the snapshot gives the same separation.
- **Treat `ask` as `auto` in Direct Build.** Rejected because it ignores the operator's configured choice.

## Consequences

- The Direct Build flow keeps exactly two reviews, the document review and this one; there is no third.
- `Backfill` converges after the review, at `step-6c`, and `Archive` starts at `step-7`.
- `expert_review_checkpoint` is required for the `archive` route item and is cleared by a rewind to `backfill` or earlier, so the regenerated artifacts are reviewed again.
- The review can edit change artifacts, so their corrections are revalidated and can revert the whole review and the work it corrected.
- The route can pause once, at the reconciliation question, when the configured setting is `ask`.

## Provenance

Change `pre-archive-expert-review`, decision "Review the completed Direct Build change before archive".

> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The Direct Build route ran its adversarial expert review at `step-2c`, after the suite gate and before the backfill, when only production files existed. `proposal.md` and `specs/` were written later by the backfill, so the review could not see or correct the change artifacts. The route also ignored the configured `expertReview.build` value `ask`: only `auto` ran the checkpoint, and `ask` skipped it. The operator wants the review at the end, over the completed change, with the findings and applied corrections reported, and with the review's changes distinguishable from the implementation's original changes.

## What Changes

The Direct Build expert review moves from `step-2c` to `step-6c`, after the backfill execution and before the archive preparation:

- `sai/policies/adversarial-expert-review.md` places the Direct Build checkpoint at `step-6c` and makes the product the run's production files plus the change artifacts already on disk (`proposal.md`, `specs/**/*.md`, and `.openspec.yaml`). It changes the non-interactive routes rule: the Plan - Unattended route stays `auto`-only, while both Direct Build entries honor `no`, `auto`, and `ask`, and an `ask` answer asks only the reconciliation question.
- `sai/commands/explore/direct-build-coordinator.md` removes `step-2c` and runs `step-6c` after Step 6. It resolves `expertReview.build` once per run through `project-settings.js`, takes a `review-delta.js` snapshot, dispatches `sai-adversarial-expert-review-worker` with the product and the allowed write paths, decides each finding (`auto` decides, `ask` asks), reverts discarded corrections, joins kept paths to the first-seen changed-path union, and re-verifies the kept state with the selected tests, `openspec validate`, `check-delta-headers.js`, and the archive plan pre-check. A failing check or a new test failure reverts the whole review. It records `expert_review_checkpoint`, emits the `archive` route checkpoint, and keeps the review inside the backfill guard window on the worker route or in its own window on the no-specs route.
- `sai/commands/direct-build/coordinator.md` reads the `expertReview.build` setting at Step 6c and honors all three values, with `ask` pausing the run at its one reconciliation question.
- `sai-state/machines/direct-build-run.js` replaces `step-2c` with `step-6c` in `STEPS`, drops `expert_review_checkpoint` from the `backfill` checkpoint requirements, requires it for the `archive` checkpoint, and clears it on a rewind to `backfill` or earlier.
- `sai/commands/explore/steps/pipeline-direct-build.md` completes `Backfill` after the Step 6c review is handled and `Build/Implement` after the suite gate.
- `AGENTS.md`, `README.md`, `docs/commands/sai-direct-build.md`, and `docs/project-settings.md` document the new position, product, and answer handling.
- `test/adversarial-expert-review.test.js`, `test/direct-build-goal-driven.test.js`, and `test/direct-build-run-machine.test.js` assert the new placement, the artifact product, the artifact checks, the checkpoint requirements, and the rewind clearing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `adversarial-expert-review`: the Direct Build checkpoint runs at `step-6c`, honors `no`, `auto`, and `ask`, includes the on-disk change artifacts in its product, and re-verifies artifact corrections.
- `expert-review-answer`: both Direct Build entries ask no Start question, an unresolved answer is `no`, and an `ask` answer runs the checkpoint and asks only its reconciliation question.
- `direct-build-run-state`: the step list carries `step-6c`, the `backfill` checkpoint no longer requires a handled review, the `archive` checkpoint does, and a rewind to `backfill` or earlier clears it.
- `direct-build-suite-gate`: a green gate continues directly to Step 3, because the expert review now runs after the backfill.
- `explore-pipeline-supervision`: the unattended flow, the three guard windows, the card ownership, the obstacle step names, and the reviewer binding point use `step-6c`.
- `explore-pipeline-selector`: the preserved Direct Build order places the expert review after the backfill.
- `mode-specific-explore-todo`: `Build/Implement` completes after the suite gate, and `Backfill` completes after the Step 6c review is handled.
- `obstacle-escalation`: the Direct Build step-budget example names `step-6c`.
- `auto-fast-implement-worker`: the implementer window is verified after the suite gate, with no Step 2c handling.
- `explore-direct-build-no-specs`: the `Backfill` route item converges after the Step 6c review, not at draft acceptance.
- `direct-build-commit-coverage`: the slice paths and the implementer path set include the Step 6c review's kept created, edited, and deleted paths.

## Impact

Modified files:

- `AGENTS.md`
- `README.md`
- `docs/adr/0000-INDEX.md`
- `docs/adr/0251-review-the-direct-build-change-before-archive.md` (new)
- `docs/commands/sai-direct-build.md`
- `docs/project-settings.md`
- `sai-state/machines/direct-build-run.js`
- `sai/commands/direct-build/coordinator.md`
- `sai/commands/explore/direct-build-coordinator.md`
- `sai/commands/explore/steps/pipeline-direct-build.md`
- `sai/policies/adversarial-expert-review.md`
- `test/adversarial-expert-review.test.js`
- `test/direct-build-goal-driven.test.js`
- `test/direct-build-run-machine.test.js`

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

- The crystallization document review remains at explore's crystallization close and is controlled by `expertReview.explore` or the set question; the two reviews are independent.
- The route label `Direct Build - Unattended` stays; the configured `ask` may pause it once at the reconciliation question.
- The project setting `expertReview.build: "ask"` is honored by both Direct Build entries.

The user declared that the issue has no drift from the current code without validating it.

> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The expert review ran only at the end of `/sai-build`, after the review worker's fixes had already been applied. The build was reviewed by the coordinator's review loops and then by a separate review worker whose findings the implement segment applied, so the expert never owned the build's code after its first implementation.

## What Changes

- `/sai-build` runs two stages after its implement segment: an expert stage, in which the adversarial expert reviews the whole build and modifies its code, and a review stage, in which the review worker patches the expert's diff and the expert accepts or retires each justification.
- Each feedback loop runs at most three rounds. Each stage closes with one local temporary commit made by the coordinator, once its feedback rounds have closed.
- The final verification runs the tests that `test-select.js` selects for the changed paths, plus `openspec validate` and `check-delta-headers.js` when change artifacts changed, on the complete state. When it fails, the expert corrects it in at most three rounds. When it still fails, the run makes no final commit, publishes nothing, keeps the temporary commits, and stops with a stopped closing report.
- When the verification passes, the coordinator squashes the run's temporary commits into one final commit of the whole build.
- `/sai-build` no longer runs the review coordinator, writes `review.md`, or runs the Assessment pass and implement segment 3. Its close prints the stage reports and the archive hint only after the final commit.
- The review worker gains a build patch mode (`mode: patch`) that writes no review file, leaves its patches in the working tree, and returns `patches`; a continuation answers the expert's retirements with `counters`.
- The worker report validator accepts the `build-review` role with the `patches` and `counters` fields, and the report transport table lists that role.
- When the expert review answer is `auto` or `ask`, the build worker of segment 1 stays alive for the expert stage instead of being disposed at the end of segment 1. Segment 1 runs with `--expert-review no`, so the stages belong to `/sai-build`.

## Capabilities

### New Capabilities

- `build-expert-review-stages`: the expert and review stages of `/sai-build`, their feedback rounds and temporary commits, the final verification, and the squashed final commit.
- `review-worker-patch-mode`: the review worker's build patch mode and its `build-review` report role.

### Modified Capabilities

- `sai-build-command`: three MODIFIED requirements (Successful implement transitions immediately; Phase-one failure blocks apply; Build strips residual fast-track tokens before resolution). Five requirements are REMOVED and re-added under new names, because their scenarios describe the removed apply and fix segments: Build is a routed two-phase composition coordinator, Re-entry uses implement collapse, Apply stops and worker isolation remain unchanged, Final navigation is apply completion, and Change resolution and envelopes are shared. Their replacements are split into one requirement per behavior, so each stays within the OpenSpec requirement length.
- `adversarial-expert-review`: four MODIFIED requirements: Checkpoint positions in the three commands; Production-only corrections in the build checkpoint; Findings stay out of the repository; Closing report of the checkpoint. One ADDED requirement, Closing report of the build stages, carries the `/sai-build` part of the closing report.
- `build-publication`: two requirements REMOVED and re-added under new names, because their scenarios describe the removed segment 3: Build records the answer in every implement run it opens (now Build records the answer once in its run state) and Build publishes a ready request once after its telemetry commit (now Build publishes a request once after its telemetry commit). Both are re-added as one requirement per behavior: the run-state record, the open session, the publication, its unattended run, the issue it closes, its ready or draft state, a failed publication, and the pending-disagreements section.

## Impact

Files changed by the implementation:

- Command cards: `sai/commands/build/coordinator.md`, `sai/commands/build/expert-review-checkpoint.md`, `sai/commands/implement/coordinator.md`, `sai/commands/review/worker.md`.
- Policy and tool: `sai/policies/worker-report-transport.md`, `sai/tools/worker-report-validator.js`.
- Tests: `test/adversarial-expert-review.test.js`, `test/build-load-cap.test.js`, `test/build-publication.test.js`, `test/change-telemetry-contract.test.js`, `test/fetch-tool.test.js`, `test/implement-family.test.js`, `test/review-command.test.js`, `test/worker-report-transport.test.js`, `test/worker-report-validator.test.js`.

Main specs made stale by this change and not updated in this run: `sai-build-command` (the review and fix segments), `adversarial-expert-review` (the build checkpoint placement, product, and closing report), and `build-publication` (the answer recorded in segment 3 and the publication after the last segment).

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

The user declared that the issue has no drift from the current code without validating it.

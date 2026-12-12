# ADR 0279: The expert policy keeps only the core its consumers share

## Status

Accepted.

## Context

`sai/policies/expert.md` held the answer resolution, one generic checkpoint procedure with document and mutations branches, and one section per command (`/sai-plan`, `/sai-build`, `/sai-deep-review`, Direct Build). Every command except Explore said that most checkpoint steps "do not apply" to it, so each consumer loaded about 27k characters to use a fraction. The snapshot and `review-delta.js` branches had no remaining consumer, and the explore checkpoint and the policy disagreed on whether a cancelled question or a failed report counts as `no`.

## Decision

`expert.md` keeps the core every consumer uses: the terms, § The answer, § Worker pass (create the worker and receive its report), § The worker, and § Closing report. Each command's rules move into its own card: the plan stage into `sai/commands/plan/coordinator.md`, the build rules into `sai/commands/build/expert-checkpoint.md`, the deep-review Assessment into `sai/commands/deep-review/coordinator.md`, and the Direct Build placement and record into `sai/commands/explore/direct-build-expert.md`. Explore's document checkpoint, with its findings and reconciliation question, moves into `sai/commands/explore/steps/expert-checkpoint.md`, loaded only while the checkpoint is pending. The mutations snapshot and revert branches are deleted. Explore's document checkpoint never treats a cancelled question or a failed report as `no`.

## Alternatives Considered

- **Keep one policy with "does not apply" notes.** Rejected: every consumer pays for the others' rules, and the notes drift.

## Consequences

- Each consumer loads only its own rules plus the shared core.
- The contradiction about cancel and failed reports at Explore's checkpoint is resolved in favor of the gate.

## Provenance

Change `explore-route-selection-pruning`, decision "D8 — Split sai/policies/expert.md by consumer, at every level", with "D6 — Explore checkpoint cancel/failed-report contradiction".

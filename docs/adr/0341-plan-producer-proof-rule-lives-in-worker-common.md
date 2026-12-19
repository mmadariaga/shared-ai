# ADR 0341: A Plan producer's proof rule lives in `plan/worker-common.md`

<!-- adr-index: refs 0285, refs 0292 -->

## Status

Accepted. Refs ADR 0285, whose producers validate and whose coordinator verifies, and ADR 0292, whose `plan-proof.js` signs the evidence.

## Context

The spec and design workers loaded `sai/commands/plan/validation.md` (4.2k) on demand whenever their brief requested proof. Of that card, a producer uses one step: run `plan-proof.js run` for the supplied check IDs and copy the receipts unchanged. The rest (approve, broker, verify, RED acceptance, write-back) is coordinator work. `worker-common.md` already restated the copy rule under `verification_receipts`.

## Decision

`plan/worker-common.md` § Messages states the producer's rule once: when the brief requests proof, run `plan-proof.js run` for each supplied check ID as its `--help` says, on no-change or validation-only work too, fix what fails, and copy the receipts unchanged to `verification_receipts`; the coordinator verifies them. `spec/steps/validation.md`, `design/steps/tasks.md`, and `design/worker.md` point there. `plan/validation.md` is unchanged and stays coordinator-side, loaded by `plan/cycle.md` and by the plan RED worker.

## Alternatives Considered

- Keep the on-demand load: each validation step of a Plan producer reads coordinator procedure it never runs.

## Consequences

Spec and design proof behavior is unchanged; each validation turn loads 4.2k less. Workers validate and the coordinator verifies, as ADR 0285 decided.

## Provenance

Change `spec-worker-prompt-standard`, decision "SW.14 — The producer's proof rule lives in `worker-common.md`; `plan/validation.md` stays coordinator-side".

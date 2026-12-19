# ADR 0344: The plan RED's producer proof rule lives in its card

<!-- adr-index: refs 0341, refs 0285 -->

## Status

Accepted. Refs ADR 0341, whose Decision names the plan RED as a loader of `plan/validation.md`, and ADR 0285, whose producers validate and whose coordinator verifies.

## Context

The plan RED loaded `sai/commands/plan/validation.md` (4.2k) on demand before every completed report. Of that card, a producer uses one step and the list of its own checks; the rest (approve, broker, verify, RED command acceptance, write-back binding) is coordinator procedure. `implement/worker-common.md` sent the plan RED to a § Plan brief that said nothing about receipts.

## Decision

`sai/commands/design/red-worker.md` § Report states the producer rule: before each report, run each step's test command and `scenario-coverage.js change {name} --cwd <root>`; when a message supplies the proof directory, approval, and check IDs, run `plan-proof.js run` for each as its `--help` says, fix what fails, and copy the receipts unchanged to `verification_receipts`. `implement/worker-common.md` says the plan RED copies its receipts as its card says. `plan/validation.md` is unchanged and is loaded only by `plan/cycle.md`.

## Alternatives Considered

- Keep the on-demand load: every report of the plan RED reads coordinator procedure it never runs.

## Consequences

The plan RED runs coverage before every report, proof or not, and loads 4.2k less. The coordinator's E3, E6, and write-back are unchanged.

## Provenance

Change `plan-red-worker-prompt-standard`, decision "RW.10 — The plan RED's producer proof rule lives in its card; it stops loading `plan/validation.md`".

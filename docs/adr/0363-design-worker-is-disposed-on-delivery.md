# ADR 0363: The design worker is disposed on delivery

<!-- adr-index: amends 0202 -->

## Status

Accepted. Amends ADR 0202, whose rule that agents keep their own prompt cache warm no longer applies to the design worker after its delivery.

## Context

After its delivery the design worker stayed alive for 106 minutes in the measured run, waiting with cache-warm wakes for expert feedback and verification questions that came late or never.

## Decision

The coordinator disposes the design worker as soon as its report is accepted and its checks pass (`sai/commands/design/coordinator.md` § Phase 1, `sai/commands/plan/cycle.md` § The worker). No worker waits idle after its delivery.

- Plan RED stays alive until the design segment closes, to answer gate failures and, under `--expert no`, to produce the integrated final proof. It is then disposed after the final proof.
- The expert contrast (E9) and the technical feedback on verification test changes use a fresh design worker, created with `design.md`, `tasks.md`, and the tests as input. `sai/commands/design/worker.md` § Expert contrast describes its message.

The code matches the planned decision.

## Alternatives Considered

- Keep the design worker warm through the expert pass: rejected because the measured wait was 106 minutes and the expert contrast needs only the artifacts.
- Ask plan RED to answer the contrast: rejected because it would review its own work.

## Consequences

No idle wait and no warming cost after the design delivery. A contrast starts from the artifacts and does not remember the design run.

## Provenance

Change `simplify-plan-design-phase`, decision "The verified Test Command and the disposal of the design worker on delivery are in scope".

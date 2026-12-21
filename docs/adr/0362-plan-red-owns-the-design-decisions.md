# ADR 0362: Plan RED owns the design decisions once it starts

<!-- adr-index: refs 0227a -->

## Status

Accepted. Refs ADR 0227a, whose rule that the code is the test oracle it extends from the interfaces to the Decisions of `design.md`.

## Context

Design-lite writes the approach decisions before any test or stub exists. Some of them only show whether they work once plan RED meets the real code. Without a clear owner, a Decision that fails in the code either blocks the run or is worked around silently.

## Decision

From the moment plan RED starts, it owns the Decisions of `design.md`, in the same way the expert worker owns the product it receives.

- `sai/commands/design/red-worker.md` § Decisions lets plan RED correct a Decision in `design.md` with the reason and name the correction in `notes`. The coordinator lists the correction in its closing report.
- `design.md` is part of plan RED's write surface for that purpose only. It holds no signature, so a correction never restates an interface.
- When a correction would change the specs or the scope of `proposal.md`, plan RED returns `needs_input` instead, and the coordinator amends in place or routes the change as it does for any spec defect. A scenario that is untestable or contradicts another is handled the same way.

The code matches the planned decision.

## Alternatives Considered

- Plan RED reports a failing Decision and design-lite revises it: rejected because design-lite is disposed on delivery, and a round trip would cost the time the change removes.
- Plan RED leaves `design.md` untouched and records the difference in `notes`: rejected because the file would keep a Decision the code contradicts.

## Consequences

The artifacts agree with the code at the end of the segment. The expert and the reviewers read corrected Decisions, with the reason in the report.

## Provenance

Change `simplify-plan-design-phase`, decision "Plan RED owns the Decisions of `design.md` once it starts".

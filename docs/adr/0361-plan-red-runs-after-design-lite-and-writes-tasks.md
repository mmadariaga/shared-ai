# ADR 0361: Plan RED runs after a decisions-only design and writes tasks.md

<!-- adr-index: amends 0199; amends 0281; amends 0166a; amends 0167a -->

## Status

Accepted. Amends ADR 0199 and ADR 0281, whose order inside `/sai-plan` (spec, design with `tasks.md`, plan RED) it changes; and ADR 0166a and ADR 0167a, whose design and tasks templates and instructions it narrows, because the design worker no longer writes `tasks.md`.

## Context

In one measured run of a real project the design worker worked 56 minutes before plan RED could start. Writing `tasks.md` took 26 minutes and the most input tokens of the phase, mostly copying 109 scenario bullets that the change's spec files already held, and `design.md` reached 29 KB for 12 decisions. The run showed no mismatch between design and plan RED, so `tasks.md` before RED was cost without a safeguard.

## Decision

The design segment runs design-lite first, then plan RED, then the deterministic write-back and the gates.

- Design-lite (`sai-2-design-worker`) writes `design.md` with `## Decisions` and `## Risks / Trade-offs` only, and delivers a verified Test Command in the `notes` of its report. It writes no `tasks.md`.
- Plan RED (`sai-2-red-worker`) is always dispatched. It decides the interfaces in code, writes the stubs and the failing tests, and then writes `tasks.md` through `sai/commands/design/steps/tasks.md`, a step file it loads once its tests fail as expected, or at once when no tests apply. Each Step is sized as one logical commit and holds an empty `**Tests**:` field that `file-manifest.js writeback` fills from the `plan_tests` of its report. `**Scenarios**` is dropped from the format. `/sai-build` still makes one local commit.
- The File Manifest lives in a `## File Manifest` section of `tasks.md`. `file-manifest.js` still reads and updates the earlier location in `design.md` for a plan of the earlier format.
- Gate failures after the write-back go to plan RED while it is alive, and to a fresh worker of the same binding otherwise. No round returns to design-lite.

The headings `## Generate design.md` and `## Generate tasks.md` keep their names, because the published specs cite them. The code matches the planned decision.

## Alternatives Considered

- Keep the order and only slim the cards and templates to an OpenSpec style: rejected because `tasks.md` would remain a model-written contract before RED, the largest measured cost.
- Plan RED straight from the specs with all design written afterwards: rejected because design did not slow RED in the measured run, and the test writer would choose the approach and the boundaries unaided.
- A fresh design worker, or the coordinator, writes `tasks.md` after RED: rejected in favor of plan RED, which already holds the tests and the files.
- A tool groups tests into Steps by capability or file: rejected because the Steps must split implementation into logical commits, which needs judgment.
- One real commit per Step in `/sai-build`: rejected as out of scope.

## Consequences

Plan RED starts sooner and the plan costs fewer tokens. Plan RED's context grows with the `tasks.md` step, and the separate step file keeps that work out of view until the tests fail. `file-manifest.js` and the `/sai-build` coordinator accept the earlier format for changes planned before this version.

## Provenance

Change `simplify-plan-design-phase`, decisions "Approach A (design-lite, then plan RED, then `tasks.md`)" and "Plan RED writes `tasks.md` at its end".

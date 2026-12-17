# ADR 0316: The archive card carries no Direct Build route

<!-- adr-index: refs 0228 -->

## Status

Accepted.

## Context

`sai/commands/archive/coordinator.md` held a § Direct Build (unattended) route and Direct Build sentences in its Start steps, guard paragraph, obstacles, and close. No caller loads that card except the two `/sai-archive` wrappers: the Direct Build coordinator (`sai/commands/explore/direct-build-coordinator.md`) runs the plan, the coverage check, the execute order, and the final commit from its own Steps 7–8, and creates the archive worker through the binding. Every `/sai-archive` run paid for text it never followed, and the card's route description drifted from the card that actually runs it.

## Decision

The archive coordinator card drops its Direct Build route and every Direct Build mention. The Direct Build coordinator stays the only owner of that route: it validates and authorizes the order, the archive worker executes it once, and an executed order is never replayed. The worker side of the order stays in the archive worker's `steps/direct-build-execute.md`.

## Alternatives Considered

- Keep the section as documentation of the route: the flow pages already draw it, and the Direct Build card is the one that runs.

## Consequences

The `/sai-archive` card covers only its own route. A Direct Build change edits the Direct Build cards and the execute step, never the archive coordinator card.

## Provenance

Change `archive-prompt-standard`, decision "A.2 — The coordinator card drops the Direct Build route it never takes".

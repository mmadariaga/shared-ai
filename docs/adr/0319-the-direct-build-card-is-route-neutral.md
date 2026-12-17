# ADR 0319: The Direct Build card is route-neutral; explore state lives in an explore overlay

<!-- adr-index: refs 0226; refs 0280 -->

## Status

Accepted. Refines ADR 0226 and ADR 0280; both stay unedited, and the run state still lives in the store on the explore route only.

## Context

`sai/commands/explore/direct-build-coordinator.md` is the run of both Direct Build entries: the Direct Build route of `/sai-explore` and `/sai-direct-build`. About a quarter of its text applied only to the explore route: the `direct-build-run@1` store and its failure fallback, resume, the document export and its force majeure, the backlog implementation start, the Step 6d retry, change telemetry, publication, and the slice transition. `/sai-direct-build` loaded all of it and spent a further paragraph of its own card telling the model to skip it.

## Decision

The card is route-neutral. Each step records its facts in the run state, which the conversation holds. A new file, `sai/commands/explore/direct-build-explore.md`, carries every explore-only rule and is fetched only by `sai/commands/explore/steps/pipeline-direct-build.md`, beside the card: its § Store mirrors each recorded fact in `direct-build-run@1` with the same event at the same point, and it owns resume, the export, the backlog start, the Step 6d retry, the change telemetry, the publication, and the slice transition. `/sai-direct-build` never loads it, so its run state stays in the conversation, as ADR 0226 decided.

## Alternatives Considered

- Keep one card with explore-only clauses: every `/sai-direct-build` run pays for text it must skip, and the provider card restates the skip.
- Give each entry its own copy of the run: two copies of the shared steps would drift.

## Consequences

The explore route loads one more file and the same text; `/sai-direct-build` loads less. A rule that only the explore route applies is edited in the overlay; a rule both entries apply is edited in the card. The overlay's § Store must name every fact the card records.

## Provenance

Change `direct-build-prompt-standard`, decision "DB.5 — split the run card into a route-neutral core and an explore overlay".

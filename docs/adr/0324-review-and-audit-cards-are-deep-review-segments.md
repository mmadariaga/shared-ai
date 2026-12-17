# ADR 0324: The review and audit cards are segments of `/sai-deep-review`

<!-- adr-index: refs 0200 -->

## Status

Accepted. Refines ADR 0200, which stays unedited.

## Context

ADR 0200 took the audits and `/sai-deep-review` out of the shared orchestration. The review card and the audit card still carried their standalone shape: their own Start (parsing, change resolution, `proposal.md`, the URL question), their own closing lines (`Review done.`, `{Audit} audit done.`), header loads the deep-review session already held, and "inside `/sai-build`" clauses, although `/sai-build` stopped loading the review card and no standalone audit command exists. The deep-review card overrode those parts in a "Differences from the standalone audit" list and read the audit card by section in path mode.

## Decision

`sai/commands/review/coordinator.md` and `sai/commands/audit/coordinator.md` stay two files, written for their only caller. They receive the resolved change, the options, and the report path from `/sai-deep-review`; they keep only their step machine, worker creation, Verify, temporary commit, and obstacles; they print no report or closing line. The deep-review overlays move into the audit card, which `/sai-deep-review` loads with `Fetch?` when its triage activates an audit. The review card's § Obstacles serves both report segments, and the audit card adds only its differences.

## Alternatives Considered

- Fold both cards into the deep-review card: the review card is always needed, but the audit card is needed only when an audit runs.
- Keep the standalone shape: dead routes that every reader has to cancel.

## Consequences

A run with no activated audit never loads the audit card. The review and audit workers name `/sai-deep-review` as the dispatcher that resolved their change.

## Provenance

Change `deep-review-prompt-standard`, decision "DR.6 — The review and audit cards become `/sai-deep-review` segments".

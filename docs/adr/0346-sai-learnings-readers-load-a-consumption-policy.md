# ADR 0346: `SAI_LEARNINGS.md` readers load a consumption policy

<!-- adr-index: refs 0341 -->

## Status

Accepted. Refs ADR 0341, the same split of a producer's rule from coordinator-side procedure.

## Context

The design research step, the RED step, the GREEN step, and the review analysis each loaded `sai/policies/sai-learnings-format.md` (7.9k) to read its § Consumption (about 1.3k). The rest of the file is the writer's (scope, location, structure, append and supersede, bootstrap), used by the implement coordinator at Close and by `lint.js sai-learnings-format`. `red-step.md` restated one of the consumption rules.

## Decision

The consumption rules live in `sai/policies/sai-learnings-consumption.md`: an entry wins over contradicting code; execution settles a doubt and the RED and GREEN workers report the entry's key and the failure in `notes`; review checks conventions against the entries; an absent file is skipped silently. The four readers fetch it on demand when the brief names `SAI_LEARNINGS.md` (or the file exists, for design research). `sai-learnings-format.md` keeps the writer side and points readers to the new policy. `sai/SAI_AGENTS.md` names both.

## Alternatives Considered

- Keep § Consumption in the format policy: every reader loads the writer's 6.6k.

## Consequences

Each reader loads about 6.6k less when the file exists, under the same rules. The writer, the linter, and the file format are unchanged.

## Provenance

Change `plan-red-worker-prompt-standard`, decision "RW.15 — `SAI_LEARNINGS.md` consumption gets its own policy; the four readers point to it".

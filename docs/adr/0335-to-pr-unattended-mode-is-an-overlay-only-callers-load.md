# ADR 0335: The `to-pr` unattended mode is an overlay only its callers load

<!-- adr-index: refs 0222, 0284, 0291 -->

## Status

Accepted. Refs ADR 0222, ADR 0284, and ADR 0291.

## Context

`SKILL.md` § 5 Unattended publication (about 4.4k) served only `/sai-plan` and `/sai-build` (with the Direct Build slice), yet every standalone `/to-pr` run loaded it. It also restated what each caller card already states before loading the skill: which operations the recorded answer covers, the `publish_pr_as_draft` value per caller, the closing fields, and the draft and ready semantics.

## Decision

§ 5 moves to `skills/to-pr/unattended.md`. The skill's preamble reaches it with a conditional fetch when a SAI coordinator runs the skill with its recorded publication answer, in place of the § 3 review and question. The overlay keeps only the mechanics both callers share: ask nothing, run § 1, § 2, and `push-query` as written, add `--unattended` to `plan-commit`, `push`, and `publish`, skip on a refusal or failure without retry or force, recover read-only, and end a case § 4 would put to the user. Each caller card owns its own publication contract (operations covered, draft value, closing fields, request state); `sai/commands/build/publication.md` is the single source of the draft and ready semantics. The refusal values, the canonical closing-origin rule, and the rule that a request field named `unattended` never enables the mode move to `to-pr.js --help`.

## Alternatives Considered

- Keep § 5 in `SKILL.md`: standalone runs keep paying for a contract they never reach, and the caller contract stays stated twice.

## Consequences

Standalone `/to-pr` never loads the unattended contract; `/sai-plan` and `/sai-build` load a 1.3k overlay instead of § 5, beside their own cards. The publication answers of ADR 0222, 0284, and 0291 are unchanged.

## Provenance

Change `to-pr-prompt-standard`, decisions "TP.12 — § 5 becomes the `unattended.md` overlay" and "TP.13 — callers own their contract; `unattended.md` keeps only the common mechanics".

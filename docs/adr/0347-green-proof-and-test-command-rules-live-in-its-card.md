# ADR 0347: GREEN's proof and `test_command` rules live in its card

<!-- adr-index: refs 0344, refs 0345 -->

## Status

Accepted. Refs ADR 0344, the same move of a producer's proof rule into its own card for the plan RED, and ADR 0345, which made the implement worker base load only what every caller uses.

## Context

GREEN's proof rule was stated in three places: `sai/commands/implement/green-worker.md` § Done, `implement/steps/green-step.md` step 3, and the `verification_receipts` bullet of `implement/worker-common.md`. The meaning of `test_command` sat in a shared bullet of `worker-common.md` that named RED and GREEN rules together, although the plan RED card (ADR 0344) and the fix RED card already state their own, and the Direct Build implementer reports neither field. The bullet also carried the expert-change value `""`, which only a relayed expert-change list uses.

## Decision

`implement/green-worker.md` § Done is GREEN's one source for both rules: run the proof check the brief names with `plan-proof.js run` and copy the receipt of the last run after the last edit, unchanged, into `verification_receipts`, otherwise run `test_command`; `test_command` repeats the brief's command, because `plan-proof.js verify` matches it against the approved check. `green-step.md` step 3 points to § Done and keeps only that the coordinator also runs the tests related to the changed files, so a test that breaks next to the change is GREEN's to fix when it is a production defect. `implement/worker-common.md` drops its `test_command` and `verification_receipts` bullets: the base carries no role-specific report field rule, and each producer card owns its own. The expert-change value `""` lives in `implement/expert-change-list.md` (ADR 0348).

## Alternatives Considered

- Keep the shared bullets: every caller of the base reads rules of other roles, and GREEN reads its rule three times.
- Move the rule to the step file only: the card is the part loaded at creation and kept in history at every continuation.

## Consequences

The plan RED, the fix RED, GREEN, and the Direct Build implementer keep every rule they had, each from its own card, and load 1.2k less from the base. The validator help, `plan-proof.js`, `implement/proof.md`, and the coordinators are unchanged.

## Provenance

Change `green-worker-prompt-standard`, decisions "GW.4 — GREEN's proof rule has one source: the card's § Done" and "GW.5 — `test_command`: each card owns its meaning; the shared bullet goes".

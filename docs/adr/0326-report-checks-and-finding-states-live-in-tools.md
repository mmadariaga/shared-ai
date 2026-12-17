# ADR 0326: Deep-review report checks and finding states live in tools

<!-- adr-index: refs 0260 -->

## Status

Accepted. Refines the checks of ADR 0260, not its write set; ADR 0260 stays unedited.

## Context

The review worker, the review card's Verify, the triage, and the Close each read `review.md` in prose: identifiers against severity headings, the three `**Surface touched:**` lines, and the `Summary:` tally. The Assessment pass checked the expert's exclusion marks in prose too: a copy of each ignored report, a diff per report, and a manual comparison with the expert's findings, while the Close and the fix tail classified fixed, excluded, open, and Question findings by reading the headings.

## Decision

`lint.js review-report <file> [--json]` checks `review.md` and returns its `counts` and its `surface_touched` values (`Yes`, `No`, or `illegible`); presence is a Verify check, legibility a triage result. The review worker runs it before it returns `completed`, the review segment's Verify and the triage read it, and the Close takes its counts from it. A new `sai/tools/finding-marks.js` lists the findings of the run's reports with their source-qualified identifiers and states (`list`), and checks the Assessment marks against the reports a `plan-git.js snapshot --preserve-file` kept before the pass (`verify [--repair]`): it accepts only an exclusion mark on a fixable, unmarked finding that exactly one expert finding names with that reason, and repairs the rest back. The expert's write set is unchanged.

## Alternatives Considered

- Keep the prose checks: the same deterministic checks written in four places, and an Assessment check that needed a private copy of each ignored report.

## Consequences

The judgment, the `ask` question, and the stop on a stuck expert stay prose. The fix tail, the Assessment's Next step, and the Close count findings with the same tool.

## Provenance

Change `deep-review-prompt-standard`, decision "DR.8 — `lint.js review-report` verifies `review.md` and returns its tally and triage values", and decision "DR.15 — A findings tool lists finding states and verifies the Assessment marks".

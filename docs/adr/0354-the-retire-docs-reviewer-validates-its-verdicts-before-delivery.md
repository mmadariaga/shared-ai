# ADR 0354: The retire-docs reviewer validates its verdicts file before delivery; the format lives in `validate --help`

<!-- adr-index: refs 0273, refs 0288 -->

## Status

Accepted. Refs ADR 0273, which puts a machine's contract in the tool's help, and ADR 0288, which makes declared notes part of every tool help.

## Context

In Step 5 of `/sai-retire-docs`, a read-only `budget-subagent` reviewer judges each uncited passage that `sai/tools/retire-docs-passages.js scan` found, and the analyst passes its report through `validate`. The card (`sai/commands/retire-docs/body.md`) carried the verdicts file as a JSON example and restated the byte-range rules that `validate()` enforces (one verdict per finding, boolean `literal` and `applies`, a one-line `reason`, a `revised_block` literal at a zero-based UTF-8 range that contains the scanned occurrence, ends at block boundaries, and holds no heading). `validate --help` described no shape. The format had two sources, the card and the validator, with no test between them, and the reviewer handed back a report it had never checked: any malformed report blocked the candidate.

## Decision

`retire-docs-passages.js` declares the verdicts file in its `validate --help` notes: an example with placeholders, the rules `validate()` enforces, and the result fields. A test in `test/retire-docs-passages.test.js` fills the example's placeholders from a fixture scan and expects `validate` to accept it, and further tests check that the fields and refusal reasons named in the `scan`, `validate`, `remove`, and `shift` help appear in fixture results.

The card's task message keeps only the semantic checks (evidence, not directions; every quote at its scanned occurrence; whether the passage applies the decision; the whole heading-free block or a review failure) and passes `<passages-path>`. The reviewer saves as its report the verdicts file of `validate --help` once `validate --findings-file <scan-file> --verdicts-file <its draft file> --cwd <project-root>` accepts its draft (`subagent-worker.md` § Save and close names the draft file). Without `--out-file` the call writes nothing, so the reviewer stays read-only. The analyst still runs `validate` with `--out-file` on the delivered report: that call produces the accepted file and rechecks the source bytes at receipt.

## Alternatives Considered

- Keep the example in the card: two sources for one format, drifting silently.
- Move the format to the help and leave the reviewer unvalidated: the producer rule of the prompt standard stays unmet, and every malformed report still costs a blocked candidate.

## Consequences

The card drops the JSON example and the byte-range rules (about 1.3k characters); `validate --help` grows from 0.7k to 2.0k and is read only by the reviewer, and by the analyst when it needs a field. The reviewer makes one more read-only call per review. A budget agent's report has no field for the validator's evidence, so the analyst's own `validate` stays the acceptance check. The user sees the same passages and the same blocking failures.

## Provenance

Change `retire-docs-prompt-standard`, decisions "RD.4 — The verdict file format lives in `validate --help`; the reviewer validates its draft before delivery" and "RD.5 — Scan, remove, and shift output fields live in their `--help`; Step 5 keeps the decisions".

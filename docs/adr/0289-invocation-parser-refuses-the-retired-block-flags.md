# ADR 0289: The invocation parser refuses the retired block flags

<!-- adr-index: amends 0282 -->

## Status

Accepted. **Amends** 0282 § Decision 1: the parser also refuses `--block-file` and `--block-hash`.

## Context

The `Ready to Propose` block is a retired format (`stored-block-dispatch`, `spec-block-intake-validation`). `/sai-plan` detected it in prose at Start 1, a carry-over from the retired `/sai-1-spec` card, while `/sai-direct-build` answered `--block-file` with its generic reference line. Neither said reliably that the format is retired.

## Decision

`invocation.js plan` and `invocation.js direct-build` refuse any `--block-file` or `--block-hash` token, bare or `--flag=value`, before any other classification, with `ok: false`, exit 1, nothing written, and the message `Cannot start /sai-<command>: <detail>`, where the detail is `change-document.js` `RETIRED_FORMAT_DETAIL`. The plan card no longer detects blocks; Start 1 passes every `--` flag the user wrote in option position to the parser. A pasted block, which has no `# <title>` line, is not a change document: it reaches the run as a change name with feedback, or ends on the invalid-input line, and is never converted.

## Alternatives Considered

- **Delete the prose sentence only.** Rejected: the specs require `/sai-plan` to name the retired format for the flag pair, and the parser already answered with a generic line.
- **Keep detection in prose.** Rejected: a token rule is more reliable in the tool, which already owns the grammar.

## Consequences

- One retired-format text, owned by `change-document.js`, serves documents, emits, and both commands' arguments.
- A user who writes `--block-file` in option position gets the retired-format line instead of the generic one.

## Provenance

Change `plan-invocation-input-review`, decision R1.2b of the `/sai-plan` section 1 review.

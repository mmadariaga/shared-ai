# ADR 0330: The change-document format is its own policy

<!-- adr-index: refs 0252a -->

## Status

Accepted. Refs ADR 0252a.

## Context

`sai/policies/issue-format.md` held both the backlog issue format and the change-document format: the `## Change` metadata section and the stored file form, hash, dispatchability, and transport (37 % of the file). A standalone `/to-backlog` draft is not crystallized and never reads that part, yet loaded it on every draft.

## Decision

`### Change — required to dispatch` and `## Change document` (with its Transport part) move to `sai/policies/change-document-format.md`. `issue-format.md` keeps the issue format and reaches the new policy with ``Fetch? `@sai/policies/change-document-format.md` `` when a crystallized change document is composed, amended, or verified. Every pointer to the moved sections names the new file; `/sai-explore`'s crystallization and the spec segment fetch both files, so they load the same content as before. `change-document.js` and `lint.js` remain the validators.

## Alternatives Considered

- Keep one file: every standalone draft keeps paying for the change-document contract.

## Consequences

`/to-backlog` drafting loads 11.5k of format instead of 17.9k. The format, file form, and transport are unchanged; only their location moves.

## Provenance

Change `to-backlog-prompt-standard`, decision "TB.22 — the change-document format leaves `issue-format.md` for its own policy".

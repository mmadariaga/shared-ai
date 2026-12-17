# ADR 0321: `invocation.js direct-build` verifies the document reference

<!-- adr-index: refs 0282; refs 0289 -->

## Status

Accepted. Refines ADR 0282 and ADR 0289; both stay unedited.

## Context

`invocation.js direct-build` took the `--document-file` and `--document-hash` pair out of the arguments and stated that it did not verify the document. The `/sai-direct-build` card then ran three deterministic steps in prose: `change-document.js verify-file`, a read of the `Change name:` line, and its stop texts. `invocation.js plan` already verified its reference form in the same call.

## Decision

`invocation.js direct-build` verifies the file with `verifyDocumentFile` and reads the change name with `readChangeName`, and returns `{ok: true, document_file, hash, change_name, expert}`. It refuses with `Cannot start /sai-direct-build: the document file does not verify against --document-hash ({problem}).` and `Cannot start /sai-direct-build: the change document needs exactly one kebab-case "Change name:" line in "## Change" (line {n}: {detail}).`; the change-name text is the one `plan` uses, parametrized by command. The card's Start runs that one call. `plan` and `build` outputs are unchanged.

## Alternatives Considered

- Keep the verification in the card: three prose steps for one deterministic check.

## Consequences

A document whose `Change name:` is not kebab-case now stops at Start. The explore route still verifies the exported pair in its own additions (`direct-build-explore.md` Start 2), because its pair does not pass through `invocation.js`.

## Provenance

Change `direct-build-prompt-standard`, decision "DB.3 — `invocation.js direct-build` verifies the document and returns `change_name`".

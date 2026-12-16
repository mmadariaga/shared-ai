# ADR 0308: The draft validator owns every backfill draft check and write

<!-- adr-index: refs 0273; refs 0285 -->

## Status

Accepted.

## Context

Before writing the drafts of `/sai-backfill`, the coordinator card spelled a fixed sequence of about 2N+4 calls: write the draft-set JSON, `validate-backfill-drafts.js validate`, `check-delta-headers.js` on the transfer directory, the fingerprint `check`, then `subagent-reports.js verify` and `materialize` once per reference. The backfill worker's Direct Build execute order repeated the same sequence, and the worker ran its own `check-delta-headers.js` as its author check. Every receiver rejection cost a `draft` attempt and a worker round trip, and the literals the validator checks (both `.openspec.yaml` forms, the POST-HOC RECORD banners, the proposal headings, the out-of-scope line) were copied into `instructions.md` as well as the tool. ADR 0273 puts a machine contract in the tool's help, and ADR 0285 has the producer of an artifact run its validator before handing it on.

## Decision

`validate-backfill-drafts.js` owns every check and the write of a backfill draft set:

- `validate` runs the reference and set checks, the canonical form, the `check-delta-headers.js` comparison of the spec drafts (copied into its private project, so only the referenced drafts are compared) against the copied main specs, then `openspec validate`. A failed comparison answers `delta-headers-invalid` with the checker's report; one that cannot complete answers `delta-headers-incomplete`, a tooling failure rather than a draft failure. A no-specs set skips the comparison, and `openspec-cli-unavailable` still wins first.
- `write --fingerprint` checks the fingerprint, verifies every reference and destination before its first write, then copies each draft byte-for-byte through the `subagent-reports.js` materialize logic it imports; it prints the written destinations, writes nothing on a failure before the first write, and lists written and unwritten destinations on a failure after it. `--only` writes only the named drafts of a checked complete set, for the Direct Build correction of named drafts.
- The backfill coordinator's ordinary route makes two calls, `validate` then `write`. The worker's execute order writes through `write`. The worker runs `validate` on its complete set as its author check before it returns the references, and the receiver still validates independently.
- The literals live in `validate --help`; `instructions.md` keeps only the choices that select them.

## Alternatives Considered

- Keep the prose sequence: every call and its failure handling stays in two cards, and the worker still learns of a receiver rejection one round trip late.
- Run the comparison on `<transfer_dir>/specs`: a spec file left in the transfer directory by an earlier set, but no longer referenced, would be compared and could fail a valid set.

## Consequences

A backfill write is two tool calls on the coordinator side, and most draft defects are fixed inside the worker before they cost a `draft` attempt. The coordinator no longer loads `scenario-preservation.md`, and the Direct Build coordinator's Step 4 no longer loads it separately. The archive boundary and the archive worker's own draft writes are unchanged.

## Provenance

Change `backfill-prompt-standard`, decision "B.10 — `validate-backfill-drafts.js` absorbs the delta-header preflight and gains `write`" and decision "B.20 — 6a/6b keep the decisions; the literals live in `validate --help`; the worker runs `validate` as its author check".

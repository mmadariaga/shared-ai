# ADR 0332: Backlog provider files hold only what the model acts on

<!-- adr-index: refs 0273, 0288 -->

## Status

Accepted. Refs ADR 0273 and ADR 0288.

## Context

The `/to-backlog` provider files (about 34k) described tool internals: how `gh`, `glab`, and `az` are invoked, the Projects index, receipt writing, the fields of every verb, the Azure SDK location IDs, and the adapter extension contract (`providers/resolution.md`), read only when adding a provider. The implementation-start assignment paragraphs had no reader: the assignment callers run the tool and never load a provider file.

## Decision

Each provider file keeps access requirements and what to report when they fail, every question and note the user sees, the provider-specific inputs the model collects, and the decision each result needs. Request shapes and the YAML input guidance live in `to-backlog.js --help`; the Azure transport contract lives in the comments of `sai/tools/azure-publication.js`; the provider extension contract moves to the repository-only page `docs/internal/backlog-provider-resolution.md`. The installed `providers/resolution.md` and `providers/azuredevops-transport.md` retire with `managedHashes` retirements for both harnesses. The Azure creation question becomes the spec's "Apply this exact work-item content and these planning changes?".

## Alternatives Considered

- Keep the files whole: every run keeps loading contracts the tool enforces.

## Consequences

Provider files drop from about 34k to 13.5k. `to-pr`'s Azure provider keeps only the rule that a missing Azure CLI or extension is reported, never installed.

## Provenance

Change `to-backlog-prompt-standard`, decisions "TB.6 — take the provider extension contract out of the installed skill" and "TB.19 — provider files keep only what the model acts on".

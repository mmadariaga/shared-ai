# ADR 0329: Backlog recovery folds the single automatic retry into one call

<!-- adr-index: refs 0217 -->

## Status

Accepted. Refines the `2026-10-18-to-backlog-safe-publication-retry` decision; Refs ADR 0217.

## Context

After a failed or uncertain publication, the skill ran a fixed sequence: `recover` or `recover-set` (read-only), then, when a `continuation` came back and the retry allowance was unconsumed, the continuing verb with that token as `confirmation` and `automatic_retry: true`. The model copied the token between two calls and tracked the allowance in prose, in three files and three provider files.

## Decision

`recover`, `recover-set`, and `recover-set-update` accept an optional boolean `auto_continue`. With `true`, the verb verifies as before; when the verification returns a `continuation` for pending work, no candidates need identifying, no `fallback` is asked, and the receipt has not consumed its automatic retry, the same call runs the continuing verb (`recover` with `confirmation` on GitHub, `continue-set`, `continue-set-update`) through the existing `backlog-publication-retry.js authorize` gate, which records the retry. The result names the outcome in `auto_continue`: `continued`, `failed`, `exhausted`, `needs-approval`, or `not-applicable`. Without the field, every verb behaves as before. An individual recovery outside GitHub never continues automatically: Azure DevOps planning continuation keeps its explicit approval.

## Alternatives Considered

- Keep the two-call sequence in prose: the model kept copying a token the tool already holds.
- Make continuation the default of every recovery verb: it would change the output of existing callers.

## Consequences

Recovery is one tool call where it was two. Read-only verification still comes first, the retry stays single and durable in the receipt, a changed representation and a consumed allowance still need an explicit answer, and a set recovery that continues runs in the background like `continue-set`.

## Provenance

Change `to-backlog-prompt-standard`, decision "TB.16 — `auto_continue` folds verification and the single retry into one recovery call".

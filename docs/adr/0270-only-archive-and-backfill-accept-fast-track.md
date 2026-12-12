# ADR 0270: Only `/sai-archive` and `/sai-backfill` accept `--fast-track`

<!-- adr-index: amends 0199; amends 0201 -->

## Status

Accepted.

## Context

Eleven command cards dropped a stray `--fast-track` (and four of them `--supervised`) from their arguments with no effect, so an old habit or a cached caller would not fail. ADRs 0199 and 0201 kept that tolerance when spec, design, and merge left the shared orchestration. No card generates either token for those commands any more.

## Decision

The accept-and-ignore rule is removed from explore, plan, spec, design, build, implement, review, deep-review, audit, merge, and direct-build. `--fast-track` exists only where it acts, in `/sai-archive` and `/sai-backfill` (`sai/policies/fast-track-flag.md`). Elsewhere a stray token follows the command's ordinary argument rules: an unknown-option error, a change name that does not resolve, or plain idea text in `/sai-explore`.

## Alternatives Considered

- **Keep the tolerance.** Rejected: compatibility text in eleven cards for a token nobody sends.

## Consequences

- A user who types the token by habit gets a visible, ordinary error instead of a silent no-op.

## Provenance

Change `explore-load-pruning`, decision "Remove the accept-and-ignore of retired flags".

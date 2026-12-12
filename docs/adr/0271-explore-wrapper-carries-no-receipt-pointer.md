# ADR 0271: The `/sai-explore` wrapper carries no receipt pointer

## Status

Accepted.

## Context

Change `explore-load-receipt` added a `Receipt:` context-pointer line to both `sai-explore` wrappers, first after the frontmatter, pointing to `body.md` § Load receipt. It covered one window: a load interrupted after the wrapper expanded and before `body.md` was fetched, observed in opencode with a queued `/from-backlog`. It was the only wrapper line outside the two-directive shape, so two wrapper-shape specs carried an exception for it. Its wording also still said "check the load receipt", while the turn check now reads the exploration state first, so a paused exploration is not reloaded.

`/sai-explore` now takes an issue URL as its argument, so queuing a `/from-backlog` during the load is rare. The line does not help after a compaction either, because it is compacted together with the wrapper.

## Decision

Both `sai-explore` wrappers lose the `Receipt:` line and follow the shared two-directive shape. The turn check lives only in `sai/commands/explore/body.md` § Load receipt, which also covers a compaction (state read through a `status` emit) and a load interrupted after `body.md` was fetched.

## Alternatives Considered

- **Keep the pointer and fix its wording.** Rejected: a per-wrapper exception and its spec and test surface for a residual window.

## Consequences

- A load interrupted before `body.md` is fetched is no longer recovered on the next turn; the user re-runs `/sai-explore`.
- `command-wrapper-body`, `thin-wrappers`, and `legacy-orchestration-retirement` no longer list a `sai-explore` receipt variance.

## Provenance

Change `explore-turn-check-pruning`, decision "Remove the wrapper `Receipt:` line".

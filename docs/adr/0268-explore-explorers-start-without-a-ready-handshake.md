# ADR 0268: Explorers start without a ready handshake

<!-- adr-index: amends 0188; refs 0202 -->

## Status

Accepted.

## Context

ADR 0188 kept a ready handshake on every subagent dispatch so a resumable handle exists before expensive work starts. It noted the handshake is redundant on Claude Code, where a background `Agent` call returns the `agentId` at launch, and required it on opencode only because `task` then blocked until the subagent finished. The opencode bindings now dispatch with `subagent(..., background: true)` and capture the returned `sessionID` at launch. Two dispatchers of `budget-explorer` still used the handshake: `/sai-explore`, through `steps/explorer-dispatch.md`, and the consumer lookup of `sai/policies/incremental-review.md`. Explorers write nothing and open no no-commit guard window, so the second reason of ADR 0188 never applied to them.

## Decision

Every `budget-explorer` is created with its goal and output contract in the creation message, through its binding: `/sai-explore` and the incremental-review consumer lookup join the other dispatchers, and the explorer no longer answers a ready probe. `steps/explorer-dispatch.md` is deleted; the explore-only lifetime rule (explorers live until the route starts; the `--no-specs` POC lane is not a route start) moves into `body.md` § Behaviors. Routed workers keep the handshake of ADR 0188, because their task must wait for the guard snapshot.

## Alternatives Considered

- **Keep the handshake for one protocol across dispatchers.** Rejected: most explorer dispatchers already skipped it, and it cost one round trip per explorer plus its own retry rules.

## Consequences

- One round trip less per explorer, and 3.2k characters less on the first explorer dispatch.
- A hung explorer is still continued or disposed through the handle captured at launch.

## Provenance

Change `explore-load-pruning`, decision "Drop the explorer ready handshake".

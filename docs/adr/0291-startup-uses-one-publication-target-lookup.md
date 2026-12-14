# ADR 0291: Startup uses one publication target lookup

<!-- adr-index: refs 0284, 0290 -->

## Status

Accepted. Amends the capture mechanics of ADR 0284.

## Context

The shared publication policy required the coordinator to chain several Git and provider lookups before asking for a publication decision. The separate results could describe different source branches or omit a second push URL.

## Decision

Plan and Build call `to-pr.js authorization-target` once for a fresh positive choice or before a pending question. The tool reuses collection and destination resolution, verifies the source branch and requires exactly one matching push URL. It returns the display context plus exact authorization or a reason verification failed. Negative and recorded answers take no startup lookup. Build associates the bytes of its saved target evidence with its worktree-bound run state, so missing, replaced or stale evidence cannot grant publication.

## Alternatives Considered

- Fold provider resolution into state inspection. This would contact providers even on some routes that do not need a target and would mix target authorization with session ownership.
- Resolve just the branch and remote before asking. These identify an upstream but do not establish which repository, base, and push URL the answer authorizes.

## Consequences

The target the user saw stays held through the reply. Plan and Build keep separate answers and publication scopes. Both still verify their destination independently at publication time; failure does not undo a successful local commit.

## Provenance

Change `build-startup-questions`, decision "Capture one exact startup publication target" (2.5).

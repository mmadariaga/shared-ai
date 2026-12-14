# ADR 0290: Implement startup is worktree-bound

<!-- adr-index: refs 0283, 0287 -->

## Status

Accepted. Amends the opening boundary described by ADR 0287; preserves its entry verdict and deferred Implement load.

## Context

Build and Deep Review share the `implement-{name}` key. Their former startup emitted status after spawning a session, so even declining a conflict could write state. A private temp path and the same base commit cannot distinguish two Git worktrees. Answer reuse before the ancestry and checkpoint checks could apply an earlier Build's choices to a start-over.

## Decision

One read-only inspection verifies the worktree binding and returns the stable id and inspection token. Build classifies continuity and resolves both answer sources there. A conflict defers answer resolution until a separate, explicitly confirmed discard. Discard restores recorded swaps first, commits retirement and answer invalidation together, then removes only verified owned resources.

After answers and the conditional Implement load, one `build-open` prepares Build and Implement and persists the ready state in one store write. Deep Review binds its review base before review commits and uses the same opening logic only when it enters its fix segment. A fresh setup failure can remove its new resources because no ready state has been persisted. Recovery preserves the original base, baselines, progress and budgets; missing replaceable resources may be reopened. Worktree and filesystem effects stay outside the run machine. Mutations check the inspected version while holding a session claim.

## Alternatives Considered

- Keep opening in prose with a read-only status verb. This leaves coupled state, Git and filesystem changes at several interruption points.
- Give each caller its own key. This avoids shared ownership checks but stops either caller from discovering conflicting work for the same change.

## Consequences

Foreign, malformed and unbound legacy runs block safely. Refusal and failed restoration leave the run available to its original owner. A blocked inspection names the preserved session file, so the user can recover an unowned or unreadable run by hand. Starting over or discarding preserves earlier local commits. Build and Deep Review still require a single active coordinator per change; the claim protects startup writes, not the subsequent worker lifecycle.

## Provenance

Change `build-startup-questions`, decision "Inspect, retire and open worktree-bound Implement runs" (2.1–2.4 and 2.8–2.10).

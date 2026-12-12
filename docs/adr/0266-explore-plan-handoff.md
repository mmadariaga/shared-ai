# ADR 0266: Replace the unattended Plan route with a Plan hand-off

## Status

Accepted.

## Context

`/sai-explore` reached `/sai-plan` through two routes: an embedded `Plan - Unattended` route that dispatched `sai-plan-coordinator` in the same chat, and a `Manual` hand-off that printed a command for another chat. The embedded route duplicated the standalone contract, required `experimental.subagent_depth 3`, and carried its own coordinator, report, telemetry, validation, and state-machine surfaces. The post-crystallization questions also asked branch, base, and publication before the route was known, so every exploration crossed three rounds and `next-slice` advanced only slice-tracking routes.

## Decision

Explore offers exactly `Direct build`, `Plan`, and `Parar`. `Plan` is the former `Manual` hand-off: it prints one example `/sai-plan` command for the first slice — the slice's importable backlog URL when published, otherwise the first two or three lines of its document ending in `...` — and tells the user to repeat the procedure for each later slice; it ends the invocation and creates no inventory. The `Plan - Unattended` route, `sai-plan-coordinator`, `next-slice`, and the hand-off warming are removed. Shared questions (backlog, assignment, route) form one batch; Direct Build questions (branch, expert checkpoint, publication, base) form the second after the route is chosen. Direct Build keeps its inventory, Archive close, and continuation. `--document-file`, `--document-hash`, and `sai-state block --export` remain for Direct Build, issue import, the benchmark, and backfill.

## Alternatives Considered

- **Keep `Plan - Unattended` as an optional route.** Rejected: the extra subagent layer and the duplicated coordinator surfaces are what this change removes.
- **Remove the document pair.** Rejected: it transports Direct Build, issue import, the benchmark, and backfill.
- **Ask branch, base, and publication before the route.** Rejected: those answers depend on the route and lengthen every exploration.
- **Print every slice command with its full document.** Rejected: crystallization already printed the documents.

## Consequences

- `/sai-plan` runs only as a standalone command; Explore hands it off in another chat.
- The unattended Plan route and its subagent-depth requirement disappear from Explore.
- Direct Build remains the only unattended route, with its inventory, Archive close, and continuation.
- Multi-slice Plan sets advance by repeating the hand-off procedure, not by `next-slice`.

## Provenance

Change `explore-plan-handoff`, decision "Remove the unattended Plan route in favor of a single Plan hand-off".

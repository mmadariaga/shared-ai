# ADR 0337: `/sai-plan` owns its assignment apply; the assignment start is a `/sai-explore` step

<!-- adr-index: refs 0239, refs 0282 -->

## Status

Accepted. Refs ADR 0239, whose no-op keep moves with the contract, and ADR 0282, whose `/sai-plan` issue import asks the assignment question.

## Context

`sai/policies/backlog-implementation-start.md` (11.5k) had two loaders. `/sai-plan` fetched it after a `Yes` to its own yes/no question and used about five of its lines (§ Advance approval); it already overrode the policy's failure rule with "reported in one line and planning continues". The Direct Build overlay of `/sai-explore` was its only other loader, and ADR 0239 already called Direct Build the policy's only runner. The route selector cited its "§ Set-level answer" and "§ Advance approval", which were bold run-ins, not sections.

## Decision

`sai/commands/plan/issue-import.md` ¶ Assignment carries its own apply: a `Yes` runs `to-backlog.js apply-assignment` with `assign` (no assignees) or `replace` (the displayed set) and the displayed actor; on `ask` it re-asks its own question with the current assignees; any other failure stays one line and planning continues. It loads no assignment policy. The rest of the contract moves to `sai/commands/explore/steps/backlog-assignment.md`, behind the `Fetch?` at Step 1 of `direct-build-explore.md`, with real `##` sections that the route selector cites. The old policy file retires, with a `managedHashes` retirement for both harnesses.

## Alternatives Considered

- Keep one shared policy with sections per caller: Plan keeps loading text it never runs, and the policy keeps a Plan-only re-ask clause.

## Consequences

A `/sai-plan` run that answers `Yes` loads 11.5k less. The Direct Build slice loads 4.1k instead of 11.5k. What Plan asks and decides is unchanged.

## Provenance

Change `backlog-assignment-prompt-standard`, decisions "BIS.1 — Plan owns its assignment apply; the policy becomes Direct Build's per-slice contract" and "BIS.13 — The contract moves to `sai/commands/explore/steps/backlog-assignment.md`".

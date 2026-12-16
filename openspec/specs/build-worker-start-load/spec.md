# build-worker-start-load Specification

## Purpose

TBD - created by archiving change lazy-report-transport. Update Purpose after archive.

## Requirements

### Requirement: Routed workers load only the worker side of the protocol at start

Every routed worker and every budget agent SHALL load `sai/policies/subagent-worker.md` at start, through its agent file or its contract, and SHALL NOT load `sai/policies/subagent-coordinator.md` at start. A worker that dispatches a budget helper (the review and backfill workers, the spec and design workers) SHALL read only the sections of `subagent-coordinator.md` its budget skill names (§ Budget helpers, § Continue, § Dispose), in path mode, before its first helper dispatch.

#### Scenario: GREEN worker start load

- **WHEN** the start load of the GREEN worker is measured
- **THEN** it includes `sai/policies/subagent-worker.md` and excludes `sai/policies/subagent-coordinator.md`

#### Scenario: A worker that dispatches a helper

- **WHEN** the review worker first dispatches a `budget-explorer`
- **THEN** it reads § Budget helpers, § Continue, and § Dispose of `subagent-coordinator.md` before that dispatch, not at start

### Requirement: Coordinators load only the coordinator side of the protocol

The `/sai-build`, implement, review, and Direct Build coordinators SHALL NOT load `sai/policies/subagent-worker.md`, and SHALL load `sai/policies/subagent-coordinator.md` before their first creation, continuation, or disposal of a worker, through the card or the worker binding it fetches. `/sai-build` SHALL defer that load until its entry verdict accepts.

#### Scenario: Implement coordinator start load

- **WHEN** the start load of the implement coordinator is measured
- **THEN** it includes `sai/policies/subagent-coordinator.md` and excludes `sai/policies/subagent-worker.md`

#### Scenario: Build entry

- **WHEN** the start load of the `/sai-build` coordinator is measured before its entry verdict
- **THEN** it excludes `sai/policies/subagent-coordinator.md`

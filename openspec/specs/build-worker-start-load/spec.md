# build-worker-start-load Specification

## Purpose

TBD - created by archiving change lazy-report-transport. Update Purpose after archive.

## Requirements

### Requirement: Build roles that create no subagent load only the author side at start

Each build-family worker that never creates a subagent, namely the fix RED, GREEN, and Direct Build implementers and the archive worker, SHALL load the author side of the shared worker report transport at start, and SHALL NOT load the receiver side or the budget side at start.

#### Scenario: A GREEN worker starts without receiver rules

- **WHEN** a GREEN worker, a fix RED worker, a Direct Build implementer, or the archive worker starts a task
- **THEN** its start load includes `sai/policies/worker-report-author.md` and excludes `sai/policies/worker-report-receiver.md` and `sai/policies/worker-report-budget.md`

#### Scenario: The archive worker states that it dispatches no subagent

- **WHEN** the archive worker card is read
- **THEN** it states that the worker uses the author side only and dispatches no subagents

### Requirement: Subagent-creating build roles load the receiver and budget sides at first subagent use

A build-family worker that creates a subagent, namely the review worker and the backfill worker, SHALL keep its start load to the author side and SHALL load the receiver side and the budget side before its first creation, continuation, or disposal of a subagent, and SHALL load them again before its next subagent operation, report receipt, report watch, or undelivered-report recovery if the loaded copy has left its context.

#### Scenario: The backfill worker loads receiver rules at first subagent use

- **WHEN** the backfill worker creates, continues, or disposes a subagent for the first time
- **THEN** `sai/policies/worker-report-receiver.md` and `sai/policies/worker-report-budget.md` are loaded before that operation is issued

#### Scenario: The review worker does not load receiver rules at start

- **WHEN** the review worker starts a task and no subagent operation has yet occurred
- **THEN** neither `sai/policies/worker-report-receiver.md` nor `sai/policies/worker-report-budget.md` is in its start load

#### Scenario: A compacted receiver reloads before it receives a report

- **WHEN** a context compaction removes the loaded receiver side while a worker result is awaited
- **THEN** the agent loads `sai/policies/worker-report-receiver.md` again before it receives, watches for, or recovers that report

### Requirement: Build-family coordinators load the receiver and budget sides and never the author side

The `/sai-build`, `/sai-3-implement`, `/sai-4-review`, and Direct Build coordinators SHALL NOT load `sai/policies/worker-report-author.md`, and SHALL load the receiver side and the budget side before their first creation, continuation, or disposal of a worker, so the receipt of reports and the recovery of undelivered reports are available whenever a worker result is awaited.

#### Scenario: A coordinator starts without the author side

- **WHEN** a `/sai-build`, `/sai-3-implement`, `/sai-4-review`, or Direct Build coordinator starts a run
- **THEN** its start load excludes `sai/policies/worker-report-author.md`

#### Scenario: A coordinator holds the receiver side before its first worker

- **WHEN** a build-family coordinator creates its first worker
- **THEN** `sai/policies/worker-report-receiver.md` and `sai/policies/worker-report-budget.md` are loaded before that creation is issued

### Requirement: Budget agents keep their agent side for every task

The `budget-explorer`, `budget-subagent`, and `budget-executor` agents SHALL load `sai/policies/worker-report-budget.md` at their first task and follow its agent side for every task.

#### Scenario: A budget agent loads its agent side at its first task

- **WHEN** a budget agent receives its first task
- **THEN** it loads `sai/policies/worker-report-budget.md` before it saves its report

### Requirement: The shared transport policy names the trigger of each conditional side

`sai/policies/worker-report-transport.md` SHALL fetch its author side, receiver side, and budget side only through conditional `Fetch?` directives, and each directive SHALL name the point at which the side is needed: the author side when a routed worker saves a report file, the receiver side before a subagent creation, continuation, or disposal, and the budget side before a subagent operation or at a budget agent's first task.

#### Scenario: The transport policy carries no unconditional side fetch

- **WHEN** the shared transport policy is parsed for its fetch directives
- **THEN** the author, receiver, and budget sides each appear only as a conditional `Fetch?` directive with a stated trigger

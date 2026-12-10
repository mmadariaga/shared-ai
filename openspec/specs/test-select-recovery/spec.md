# test-select-recovery Specification

## Purpose

TBD - created by archiving change test-select-js-select-recovers. Update Purpose after archive.

## Requirements

### Requirement: Transient selection failure is retried once

`test-select.js select` SHALL run one internal retry when a selection falls back with a transient reason (`sync-failed`, `codegraph-error`, `timeout`, `invalid-output`, or `unindexed-file`). The retry SHALL run one `codegraph sync` and the whole selection again with a fresh `--timeout-ms` deadline, and its result SHALL carry `retried: true` and the first run's reason as `first_reason`.

#### Scenario: A transient failure that the retry clears is trusted

- **WHEN** the first run of `select` falls back with `codegraph-error` and the retried run completes with a trusted selection
- **THEN** the result is `selected`, carries `retried: true`, and carries `first_reason: "codegraph-error"`

#### Scenario: A retry that fails again stays untrusted

- **WHEN** the first run falls back with `timeout` and the retried run falls back again with `timeout`
- **THEN** the result is `full`, carries `retried: true` and `first_reason: "timeout"`, and no third run starts

### Requirement: Stale index is remedied by its cause

When `select` answers a `stale-index` fallback and `.codegraph/` exists, the tool SHALL apply the remedy that the cause calls for and then run the selection once more. A rebuild in progress SHALL be waited out. An index that needs a rebuild (an extraction-version mismatch, `reindexRecommended`, `filesNeedingReindex` greater than zero, or a `state` other than `complete`) SHALL be rebuilt with `codegraph index`. Pending changes SHALL be synced with `codegraph sync`. The result SHALL carry `remediation: {action, outcome}`.

#### Scenario: An index that needs a rebuild is rebuilt

- **WHEN** `select` falls back with `stale-index`, `.codegraph/` exists, and the status reports an extraction version other than the current one
- **THEN** the tool runs `codegraph index`, runs the selection once more, and the result carries `remediation` with `action: "index"` and `outcome: "done"`

#### Scenario: Pending changes are synced

- **WHEN** `select` falls back with `stale-index` because pending changes remain after the sync, and `.codegraph/` exists
- **THEN** the tool runs `codegraph sync`, runs the selection once more, and the result carries `remediation` with `action: "sync"`

#### Scenario: A rebuild in progress is waited out

- **WHEN** `select` falls back with `stale-index` and the status reports a rebuild in progress
- **THEN** the tool polls the status until the rebuild ends, runs the selection once more, and the result carries `remediation` with `action: "wait"`

### Requirement: Remediation runs within its own budget

The `codegraph index` and the rebuild wait SHALL share one budget set by `--index-timeout-ms`, whose default is 600000 milliseconds. The sync remedy SHALL keep `--timeout-ms`. A remedy that does not finish within its budget SHALL leave the selection `full` with the degraded set of the first run and SHALL NOT run the selection again.

#### Scenario: A rebuild that does not finish within the budget stays untrusted

- **WHEN** the status keeps reporting a rebuild in progress until `--index-timeout-ms` has elapsed
- **THEN** the result is `full`, carries the first run's degraded set, and carries `remediation` with `action: "wait"` and an outcome other than `done`

### Requirement: Selection runs at most twice and never creates an index

A selection SHALL run at most twice. The run that follows a retry or a remedy SHALL report its own result and SHALL trigger no further retry or remedy. The tool SHALL NOT create an index when `.codegraph/` is absent.

#### Scenario: A remedy that leaves the index stale is reported, not remedied again

- **WHEN** the run after a remedy falls back with `stale-index` again
- **THEN** the result is `full` with reason `stale-index`, carries `remediation`, and no further remedy runs

#### Scenario: No index is created without a codegraph directory

- **WHEN** `select` runs and `.codegraph/` is absent
- **THEN** the tool runs no `codegraph index` and the result is `full` with reason `no-index`

### Requirement: Other fallbacks are neither retried nor remedied

`select` SHALL NOT retry or remedy the fallbacks `no-binary`, `no-index`, `deleted-file`, `base-index-failed`, and `no-dependents`.

#### Scenario: A missing binary is not retried

- **WHEN** `select` falls back with `no-binary`
- **THEN** the result is `full` with reason `no-binary` and carries neither `retried` nor `remediation`

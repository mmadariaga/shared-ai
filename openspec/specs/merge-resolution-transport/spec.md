# merge-resolution-transport Specification

## Purpose
Define how merge worker results travel as files in per-worker report directories and reach `merge.js` only after `receive` validated them.

## Requirements

### Requirement: Merge worker results travel as run-directory files

The merge coordinator SHALL open one report directory per merge worker, a replacement included, with `subagent-reports.js open --harness <claude|opencode>`, through the `subagent-reports.js open` grant the `merge-command` profile inherits from `coordinator`; the `merge-command` profile SHALL carry no `subagent-reports.js` shell grant of its own. Every message to the worker SHALL name the expected file (`--report-file merge-<n>.json`), and the worker SHALL save each step report into it with `subagent-reports.js put --command merge`, and end with a closing line, returning no reference or hash. Before reading any field the coordinator SHALL run `subagent-reports.js receive --dir <report directory> --path <expected file> --command merge`, which validates the report with `worker-report-validator.js` in one call. It SHALL hand on the accepted report's path to `merge.js resolution --source`, SHALL check an accepted `resolve` or `reuse` report with `merge.js resolution --source <report>`, and SHALL give a replacement worker a hand-over file instead of reconstruction fields. `merge.js` SHALL keep its own `validateText(..., 'terminal', { command: 'merge' })` check of the resolution report in `resolutionFromSource`, closed to the merge role fields. The merge run state SHALL record each worker's directory so a resumed run disposes the right one.

#### Scenario: Apply report is checked from its path

- **WHEN** the worker's handback arrives after a `resolve` report
- **THEN** the coordinator receives the expected file with `--command merge` and passes the accepted report's path to `merge.js resolution --source`, which validates the report again itself

#### Scenario: An invalid merge report is an obstacle

- **WHEN** the expected file is missing, holds an inline result, or holds a report whose status is `blocked`, `done`, or `escalate`
- **THEN** `receive` answers `report-invalid` and the coordinator treats it as an obstacle of the step it answers, reading none of its fields

#### Scenario: A replacement has its own directory
- **WHEN** the coordinator replaces the merge worker
- **THEN** it opens a new report directory for the replacement and disposes the old worker and its directory first

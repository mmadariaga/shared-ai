# budget-agent-report-delivery Specification

## Purpose

TBD - created by archiving change budget-agents-deliver-file-references. Update Purpose after archive.

## Requirements

### Requirement: Budget agents save every result into the file their dispatcher names

`sai/policies/subagent-worker.md` SHALL be the single source of how `budget-explorer`, `budget-subagent`, and `budget-executor` save their results, whoever dispatches them. Every message to a budget agent SHALL open with `--report-dir <dir>` and `--report-file <name>`. The agent SHALL save its complete answer, its task's output contract, with `subagent-reports.js put --exclusive` and no `--command` into that named file, and SHALL deliver one short closing line by the rule of `sai/policies/subagent-worker.md` § Save and close: `SubagentHandback` when its session offers that tool, otherwise as its final text. There is no inline-text mode, no `{path, sha256}` return, and no `warming:` line.

#### Scenario: an explorer saves its result

- **WHEN** a dispatcher sends a `budget-explorer` a task with `--report-dir <dir>` and `--report-file explorer-1.md`
- **THEN** the explorer saves its result in `<dir>/explorer-1.md` with `put --exclusive` and no `--command`, and it delivers its closing line by that rule

#### Scenario: a task without the envelope lines

- **WHEN** a budget agent receives a task without `--report-dir` or `--report-file`
- **THEN** it does no work and replies with one line naming the missing line

### Requirement: Dispatchers name the file, read it directly, and close the helper directory

`sai/policies/subagent-coordinator.md` § Budget helpers SHALL define the dispatcher side. A worker that dispatches a helper SHALL open the helper's directory inside its own report directory with `subagent-reports.js open --parent <worker dir>`, so the coordinator's watch on the worker counts the helper's writes; a coordinator or a main session SHALL open a plain one with `open --harness <claude|opencode>`. On the helper's handback the dispatcher SHALL read the named file directly, with no `receive`, no validator, no watch, and no ping. A missing file SHALL be asked for once, as the result of the work already done; a second miss SHALL be a failed helper dispatch. A helper directory SHALL NOT be renamed at the helper's dispose; its owner SHALL close it at its own end, and a directory whose files pass to a later phase (Plan's research directory) SHALL close with the run. There is no ledger, no `accept`, and no recovery of an unreported file.

#### Scenario: a worker's helper counts as the worker's activity

- **WHEN** a review worker dispatches a `budget-explorer` and the explorer writes its result
- **THEN** the helper directory lies inside the worker's report directory and the coordinator's watch on the worker sees the write

#### Scenario: a missing result file

- **WHEN** a helper ends its turn and the named file does not exist
- **THEN** the dispatcher asks it once for the result of the work already done, and a second miss is a failed helper dispatch

### Requirement: Budget reports carry no schema and no validator

A budget report SHALL follow the output contract of its task and SHALL have no closed schema, no `--command` row in `worker-report-validator.js`, and no `outcome`. `subagent-reports.js` SHALL have no sub-command of its own for budget agents.

#### Scenario: the validator has no budget row

- **WHEN** the validator's command table is read
- **THEN** it has no row for a budget agent

### Requirement: The budget-executor writes only inside the SAI temp root

The `executor` capability profile (`budget-executor`) in `sai/install-manifest.json` SHALL grant `write: "temp"`, so its one write of its own is its report file in the SAI temp root; the `research` profile (`budget-explorer`) SHALL keep `write: "temp"` and its `subagent-reports.js put` and `live` shell grants, and the `task` profile (`budget-subagent`) SHALL stay unchanged. Every command profile whose card dispatches budget agents SHALL allow `subagent-reports.js open` and `close`.

#### Scenario: the executor profile resolves to temp-only writes

- **WHEN** the `executor` profile is resolved
- **THEN** its `write` grant is `"temp"` and it gains no repository write

### Requirement: Budget skills carry the report-delivery rule on both harnesses

The Claude Code and opencode `budget-explorer`, `budget-subagent`, and `budget-executor` skills SHALL point to `sai/policies/subagent-coordinator.md` § Budget helpers, § Continue, and § Dispose, read in path mode, as the single source of the envelope lines (`--report-dir <dir>` and `--report-file <name>`), the dispatcher's direct read of the named file, the directory, the missing-file retry, continuation, and dispose, and SHALL NOT restate them. No skill SHALL name a `--harness` envelope line.

#### Scenario: each skill points to the envelope rule

- **WHEN** any of the six budget skills is read
- **THEN** it sends the dispatcher to `subagent-coordinator.md` § Budget helpers for the envelope lines and the read of the named file, without restating them

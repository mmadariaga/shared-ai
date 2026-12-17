# unattended-audit-coordinator Specification

## Purpose
TBD - created by archiving change audits-run-unattended-goal-driven. Update Purpose after archive.

## Requirements

### Requirement: The three audits share one segment card of /sai-deep-review

`sai/commands/audit/coordinator.md` SHALL be the audit segment of `/sai-deep-review`, its only caller, which loads it with `Fetch?` when its triage activates at least one audit. The card SHALL take the resolved change, each activated audit (`security`, `performance`, or `accessibility`) with its options, and its report path from `/sai-deep-review`, SHALL read no `options.md`, and SHALL load none of `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, `no-commit-guard`, `bounded-dispatch-retry`, or `composition.md`.

#### Scenario: The deep review hands the audit segment its cycles
- **WHEN** `/sai-deep-review my-change --tier backend` activates performance
- **THEN** the audit segment runs the performance cycle with `--tier backend` and the resolved `--parent-branch`, and reads no `options.md`

### Requirement: /sai-deep-review validates the arguments and resolves the change for the audits

`invocation.js deep-review` SHALL validate the arguments, resolve the change, verify its `proposal.md`, and resolve the parent branch of a diff scope before any audit cycle exists, with the stop texts of `/sai-deep-review`. The audit segment and the audit workers SHALL NOT resolve the change or validate options.

#### Scenario: Fast-track is an unknown option
- **WHEN** a user invokes `/sai-deep-review my-change --fast-track`
- **THEN** the run prints `Cannot start /sai-deep-review: unknown or malformed argument '--fast-track'. The parent branch is passed as --parent-branch <branch>.` and writes nothing

### Requirement: The audit coordinator runs one worker cycle per audit

The coordinator SHALL run each audit as a cycle for one worker: spawn a `sai-state` session keyed `{audit}-{name}`, `reset` the `{audit}-steps@1` machine, open the cycle's report directory, create the audit's named worker with its task as the creation message, opening with `--report-dir <report directory>` and then `Active step: <stage> — follow <pointer>` and naming the change, the options as given, and `openspec/changes/{name}/{audit}.md`, pass every accepted progress report to `sai-state emit <id> {audit}-steps@1 --progress --report-dir <report directory> --report-file <expected file>`, which reads and validates those bytes, never rewriting the payload, and send the next pointer from the response. When the store fails, it SHALL send pointers from the static step order the worker card lists. The cycle SHALL hold no state outside its own session and the report directory path kept in the conversation, so that another command can drive several cycles at once while issuing every `sai-state` call and every commit one at a time. The coordinator SHALL `close` the session before ending in any outcome.

#### Scenario: A skip batch advances the machine
- **WHEN** the worker returns a progress report with several step ids because it skipped a stage
- **THEN** the coordinator passes its reference to the progress emit of `{audit}-steps@1`, which validates it, and sends the pointer of the next step that still has work

#### Scenario: The store fails
- **WHEN** a `sai-state` emit fails
- **THEN** the coordinator sends the next pointer from the static order and the run continues

### Requirement: Audit workers share one worker-common contract

`sai-5-security-worker`, `sai-6-performance-worker`, and `sai-7-accessibility-worker` SHALL load `sai/commands/audit/worker-common.md`, which defines no ready handshake (the creation message carries the task), follows `sai/policies/subagent-worker.md`, and defines the reports: a progress report carrying `event: progress`, `step_ids`, and empty `changed_files`; a `needs_input` report carrying `question` and `options`; a `completed` report carrying `report_path` and `counts`; and a `failed` report. The report shapes SHALL live in `sai/tools/worker-report-validator.js` (`validate --help`), not in the card: the security `counts` with exactly `critical`, `high`, `medium`, and `low`, and the performance and accessibility `counts` with those keys plus `informational`; the card SHALL state only which key differs. A test SHALL fail when the `counts` keys of a shape in the card differ from that audit's validator keys. The worker SHALL strip the `--report-dir` line of its creation message, save every report into the file the message names with `subagent-reports.js put --exclusive --command <its audit>`, so `put` validates the draft before it writes, and end each turn with a closing line; a result carried inline is no report, and the retired `step-done` and `question` events SHALL be invalid reports. The boundaries SHALL be: write only `openspec/changes/{change-name}/{audit}.md` plus the report drafts and saved reports in the report directory, fix no finding, run no repository-changing git command and no `openspec` command, and dispatch only `budget-explorer`. Each worker card SHALL keep only its audit's plan of step ids and batching rules. The security `counts` SHALL carry no `informational` key, and a Not Applicable report SHALL carry every `counts` key of its audit at zero. The worker bindings SHALL render from the standalone worker template with only the create and continue calls.

#### Scenario: A worker writes outside its report
- **WHEN** an audit worker would need to edit production code to fix a finding
- **THEN** it records the finding in the report and changes no other file

#### Scenario: A worker returns a report reference
- **WHEN** an audit worker completes a step
- **THEN** it saves a progress report into the file the message names and ends its turn with a closing line

#### Scenario: The card shape drifts from the validator
- **WHEN** `sai/commands/audit/worker-common.md` carries a fenced report shape, or its counts rule differs from `COMMAND_FIELDS` for that audit
- **THEN** `test/audit-worker-counts.test.js` fails for that audit

### Requirement: Worker questions become assumptions unless they change the report

The coordinator SHALL answer a worker `needs_input` report's `question` when the change, its artifacts, or the repository answer it, and SHALL record that answer as an assumption in the closing report. A question whose answer would not change the report SHALL be answered with the coordinator's best reading and recorded as an assumption. Only a question that nothing answers and whose answer would change the report SHALL be escalated to the user through the native picker, with the worker's `options` or options the coordinator writes that each name a different way forward.

#### Scenario: The repository answers a question
- **WHEN** the worker returns a `needs_input` report asking which parent branch to diff against and the repository configuration answers it
- **THEN** the coordinator answers the worker and lists the answer as an assumption in the closing report, asking the user nothing

### Requirement: Each audit verifies and commits only its report

On a `completed` result the coordinator SHALL verify the report before committing it: the report exists and is non-empty, `node <lint> audit-report {report} --audit {audit}` exits 0, `node <check-cited-paths> audit-report {name} --audit {audit}` exits 0, and the worker's `counts` agree with the report's `Summary:` tally. It SHALL then commit that report alone as the temporary commit `chore(deep-review): temporary commit of {audit}` through `plan-git.js checkpoint`, which never stages an ignored path, never pushes, and leaves any other staged path out. An ignored report SHALL stay on disk uncommitted and the `/sai-deep-review` close SHALL say so. A `failed` result SHALL commit nothing. The segment SHALL print no closing line of its own.

#### Scenario: A verified report is committed
- **WHEN** the security worker completes and both checks exit 0
- **THEN** the coordinator commits only `openspec/changes/{name}/security.md` locally as a temporary commit and pushes nothing

#### Scenario: An ignored report
- **WHEN** the project ignores the report path
- **THEN** `checkpoint` creates no commit and the close states the report was left uncommitted because the project ignores it

#### Scenario: Previously staged files stay out
- **WHEN** another path is already staged before the audit commits
- **THEN** the commit contains only the report path, and the other path stays staged

### Requirement: Audit obstacles have a bounded attempt budget

The coordinator SHALL treat a worker report that does not validate, an invalid or unreadable audit report (the Verify check failing), a silent worker, and a drifting worker as obstacles, each with a budget of 3 attempts, where an attempt is a response with an approach different from the previous one: a corrected instruction to the same worker naming the defect, a replacement worker that receives a hand-over note and no prior history, opens its creation message with the same `--report-dir` line, and audits from the first step, or a mechanical repair that never adds, removes, or rewrites a finding. The first invalid worker report SHALL go back to the same worker with the validator's errors, and a second consecutive invalid report from that worker SHALL replace it, each counting as one attempt. An exhausted budget SHALL NOT escalate: the audit SHALL be recorded `failed` with its last obstacle, commit nothing, and leave any earlier report as it was, while the other audits finish.

#### Scenario: A tally mismatch is repaired
- **WHEN** the `audit-report` check fails only because the `Summary:` tally miscounts the findings
- **THEN** the coordinator may repair the tally mechanically, re-verify, and commit, without changing any finding

#### Scenario: The budget is exhausted
- **WHEN** three different approaches fail to produce a valid report
- **THEN** the audit is recorded `failed` with its last obstacle, nothing is committed for it, and the other audits finish

#### Scenario: Two consecutive invalid reports replace the worker
- **WHEN** the same audit worker returns a second consecutive report that does not validate
- **THEN** the coordinator disposes it and creates a replacement whose creation message opens with the same `--report-dir` line, counting each invalid report as one attempt

### Requirement: An audit run regenerates its report from scratch

A new audit run SHALL regenerate the report completely and SHALL NOT resume an interrupted run or read an earlier report; earlier findings, their ` (FIXED)` marks, and user deletions are replaced. The audit command SHALL fix no finding.

#### Scenario: A rerun after interruption
- **WHEN** an audit run was interrupted and the user runs the command again
- **THEN** the new worker audits from the first step and writes a fresh report

### Requirement: Audit step machines deliver the step files by pointer

`sai-state` SHALL register `security-steps@1`, `performance-steps@1`, and `accessibility-steps@1`, each built with `sai-state/machines/linear-steps.js`, whose first step is the audit's fileless scope step and whose remaining steps point at the files under `sai/commands/{audit}/steps/`. The former `security-standalone@1`, `performance-standalone@1`, and `accessibility-standalone@1` machines SHALL NOT be registered, and `/sai-deep-review` SHALL drive the same `{audit}-steps@1` machines in its audit cycles.

#### Scenario: Reset names the first filed step
- **WHEN** the coordinator resets `security-steps@1`
- **THEN** the response points at `sai/commands/security/steps/discover-module-map.md` and the worker runs `resolve-security-scope` inline before it

### Requirement: The audit coordinator validates every audit report before acting

The audit coordinator SHALL follow `sai/policies/subagent-coordinator.md`. Before creating a worker, a replacement included, it SHALL open that worker's own report directory with `subagent-reports.js open --harness <claude|opencode>` and keep the returned path in the conversation; when the directory cannot be opened it SHALL print the error and end the run before any dispatch, writing nothing. Every message to the worker SHALL open with `--report-dir <dir>` and `--report-file {audit}-<n>.json`. On each handback, before it reads any field, the coordinator SHALL run `subagent-reports.js receive --command security|performance|accessibility` for its audit on the expected file; an accepted progress report SHALL then go to the progress emit in reference mode, and a terminal one SHALL be acted on through its `payload` only, without reading the file again. When the tool cannot be resolved, the run SHALL stop on that obstacle without interpreting the report. A `cancelled` report SHALL be an obstacle of the run. The coordinator SHALL close the report directory with `subagent-reports.js close` when the run closes with its report verified, and a failed, stopped, or unanswered run SHALL keep it. Claude Code and opencode SHALL behave identically.

#### Scenario: The task message carries the report directory

- **WHEN** the coordinator creates an audit worker with its task
- **THEN** the creation message opens with `--report-dir <report directory>`, followed by the `Active step:` pointer line, the change, the options, and the report path

#### Scenario: The report directory cannot be opened

- **WHEN** `subagent-reports.js open` fails at the start of an audit run
- **THEN** the coordinator prints its error and ends the run before creating the worker, writing nothing

#### Scenario: A terminal report is validated with its audit command

- **WHEN** the performance worker returns the reference of a `completed` report
- **THEN** the coordinator validates it with `--kind terminal --command performance` before it reads `report_path` or `counts`, and runs the Verify check only after acceptance

#### Scenario: A retired inline event is an invalid report

- **WHEN** an audit worker returns `event: step-done` or `event: question` inline instead of a report reference
- **THEN** the coordinator treats the message as an invalid report and does not advance the step machine

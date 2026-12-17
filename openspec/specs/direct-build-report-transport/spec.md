# direct-build-report-transport Specification

## Purpose
Deliver full Direct Build worker reports through private file references and validate the exact verified bytes without coordinator transcription.

## Requirements

### Requirement: Full Direct Build reports use private references

For the full Direct Build - Unattended route in Claude Code and opencode, the coordinator SHALL open one private report directory per worker (one per replacement too) with `subagent-reports.js open --harness <claude|opencode>`, record it in the run state, and open every message to the implementation, backfill, and archive workers with the envelope lines `--report-dir <absolute path>` and `--report-file <role>-<n>.json`, ahead of its task. Workers SHALL strip both lines before parsing their ordinary input and retain the directory across same-worker continuations. The implementer SHALL also strip the two chat-language lines that follow them, write its `summary` and `question` in that language, and keep fixed literals (its expert-change verdict lines and option values) as written. A full-route task lacking the lines SHALL report missing transport without work. The standalone `/sai-backfill` and `/sai-archive` routes SHALL disclose a report directory the same way, opened by their own coordinators. No worker SHALL send a ready return, and the `--no-specs` POC transport SHALL remain unchanged.

#### Scenario: Report storage is disclosed in the creation message
- **WHEN** the coordinator creates a full Direct Build worker with its task
- **THEN** it supplies the worker's own report directory and the expected file as the outermost lines, ahead of any backfill transfer-directory line, and the worker retains the directory outside its invocation envelope

#### Scenario: Full route has no report directory
- **WHEN** a full Direct Build task lacks its envelope lines
- **THEN** the worker reports the missing transport without performing task work

### Requirement: Workers preserve complete reports without inline copying

Each full-route worker SHALL compose its ordinary closed report, including role-specific fields, and save the complete JSON or YAML through `subagent-reports.js put --exclusive --command <its command>` into the file the coordinator named for that message; `put` SHALL validate the draft before it writes, and on `outcome: report-invalid`, with nothing written, the worker SHALL correct the draft from its `errors` and run the same `put` again in the same turn. It SHALL end its turn with a short closing line and SHALL NOT return a `{path, sha256}` reference or a `warming:` line. Each message names a new file, so earlier reports are retained. Backfill draft references SHALL stay inside the report and name their separate draft directory. A report-creation failure SHALL end the turn with one line naming the error and the draft path, not a substitute lifecycle report.

#### Scenario: A complete report is saved in the named file
- **WHEN** a full-route worker completes a bounded stretch or requests input
- **THEN** it saves its unchanged complete report in the named file and ends with a closing line, without inserting report contents into a coordinator-authored shell command

#### Scenario: An invalid draft is fixed before it is saved
- **WHEN** `put --command` answers `report-invalid`
- **THEN** nothing was written, and the worker corrects the draft from `errors` and runs the same `put` again

#### Scenario: Backfill reports contain separate draft references
- **WHEN** a backfill worker reports its drafts
- **THEN** the report carries `draft_references` that name the separate transfer directory, with their content hashes

#### Scenario: Report creation fails
- **WHEN** the transfer helper cannot save a report
- **THEN** the worker ends its turn with one line naming the error and the draft path, without an inline lifecycle-report fallback

### Requirement: Validator verifies and validates a single report read

`worker-report-validator.js` SHALL provide `validateFile(dir, reference, kind, options)` and a CLI file mode using `--report-dir` and `--report-file` together, with an optional `--report-hash` for a hashed shared artifact. File mode SHALL not read stdin. It SHALL use the transfer helper to check the location inside the directory and the safe file identity, and SHALL validate the same byte buffer from one read, without a later report-file read. CLI responses SHALL retain first-key `received_at`. Only successful validation SHALL return `outcome: accepted` with the parsed `payload`. Original report bytes SHALL remain unchanged.

#### Scenario: Valid report is read once
- **WHEN** a named report file contains a valid report
- **THEN** file mode validates the same one-read buffer and returns accepted with the parsed payload, ignoring stdin

#### Scenario: Verified content is unsupported or invalid
- **WHEN** the bytes contain invalid UTF-8, unsupported raw control characters, or a malformed report
- **THEN** the outcome is report-invalid without an accepted payload or silent correction, and the evidence remains byte-identical

#### Scenario: Partial reference arguments do not fall back
- **WHEN** `--report-file` is supplied without `--report-dir`
- **THEN** the CLI exits 2 with a usage error instead of reading stdin

#### Scenario: Supported content remains faithful
- **WHEN** JSON or YAML contains quotes, shell-like text, non-ASCII content, CRLF, or nested draft references
- **THEN** accepted payload values preserve that content while the stored report bytes remain unchanged

### Requirement: Receiver consumes only accepted payloads

On each worker handback the coordinator SHALL run `subagent-reports.js receive --dir <worker dir> --path <expected file> --command <command>` before it reads any field, where `<command>` names the command whose role fields and outcomes the report may carry (`implement` for RED and GREEN; `spec` or `design` for the plan workers; `review` for the review worker; `security`, `performance`, or `accessibility` for the audit worker of that audit; `commit`, `archive`, `backfill`, or `merge` for the worker of that command, standalone or, for `archive` and `backfill`, in Direct Build; `direct-build` for the Direct Build implementer; `expert` for the expert worker; `build-review` for the review worker of the `/sai-build` review stage). It SHALL use the accepted parsed payload without another file read. A missing expected file SHALL be an invalid report. An unaccepted report SHALL grant no lifecycle status or changed-path claim.

#### Scenario: Accepted report drives ordinary handling
- **WHEN** `receive` returns accepted
- **THEN** the coordinator consumes its parsed payload through ordinary lifecycle handling without re-reading or transcribing the report

#### Scenario: Missing expected file
- **WHEN** the worker's handback arrives and the expected file does not exist
- **THEN** `receive` answers `report-invalid` and the invalid-report ladder applies

#### Scenario: Standalone commands name their own validator command
- **WHEN** the commit, archive, backfill, or merge coordinator receives a worker report on its standalone route
- **THEN** it passes `--command commit`, `--command archive`, `--command backfill`, or `--command merge` respectively

### Requirement: Full-route failed reports carry the failure fields

`node sai/tools/worker-report-validator.js validate --help` SHALL state, among the role fields, that a `failed` report of a Direct Build, archive, or backfill worker carrying `resolved_change_name` also carries `failure_class` (one of `blocking-contradiction`, `validation-failed`, `generation-error`, `dispatch-failed`, `envelope-contract-violation`, or `unclassified-worker-fault`) and a boolean `unrecoverable`, as role fields of the workers that carry `resolved_change_name`, on every route they run, that no other worker carries. Each such worker SHALL compose the report of its own contract with these fields. `failure_class` SHALL be worker-authored evidence, not an eligibility gate: the coordinator SHALL decide the response under `sai/policies/obstacle-escalation.md`. A worker SHALL set `unrecoverable: true` only when its own evidence shows that continuing is unsafe, and neither field SHALL be written into a repository artifact. Report delivery and validity recovery SHALL be handled as an obstacle under the same policy.

#### Scenario: A failed full-route report carries the failure fields

- **WHEN** a Direct Build, backfill, or archive worker on the full route returns `failed` after its change name resolved
- **THEN** its saved report carries `failure_class` and `unrecoverable` beside `status`, `summary`, `changed_files`, and `resolved_change_name`

#### Scenario: The failure class does not gate the response

- **WHEN** the coordinator receives a failed report with `unrecoverable: false`
- **THEN** it decides the response under `sai/policies/obstacle-escalation.md` and treats the fields as evidence only

#### Scenario: A standalone failed report carries the failure fields

- **WHEN** a backfill or archive worker of a standalone `/sai-backfill` or `/sai-archive` run returns `failed` after its change name resolved
- **THEN** its saved report carries `failure_class` and `unrecoverable` as on the full route

### Requirement: Two shared protocol policies

`sai/policies/subagent-coordinator.md` SHALL be the single source of how a coordinator runs, receives, and disposes its workers, and `sai/policies/subagent-worker.md` of how a routed worker saves its report and ends its turn, for every routed worker: the RED and GREEN workers of the implement segment, the spec and design workers of the plan commands, the review worker, the audit workers, the commit, archive, backfill, and merge workers, and the implementation, backfill, and archive workers of the full Direct Build - Unattended route. The report schema and the role fields of each command SHALL live in `worker-report-validator.js validate --help`. The run state that keeps the report directories SHALL be `plan-run@1` for the plan commands, `implement-run@1` for the implement segment, `merge-run@1` for `/sai-merge`, `direct-build-run@1` for Direct Build on the `/sai-explore` route, and the conversation elsewhere. `sai/policies/worker-lifecycle.md`, `worker-report-receiver.md`, `worker-report-transport.md`, `worker-report-author.md`, `worker-report-budget.md`, and the earlier `direct-build-report-transport.md` SHALL be retired paths of `sai/install-manifest.json` for Claude Code and opencode. Only the `--no-specs` POC SHALL keep its existing transport. Claude Code and opencode SHALL produce and validate reports identically.

#### Scenario: The retired policies leave the installation

- **WHEN** install or project refresh runs on Claude Code or opencode
- **THEN** the installed copies of the five retired protocol policies are deleted as manifest-declared retired paths

#### Scenario: Every worker family follows the worker policy

- **WHEN** a commit, archive, backfill, merge, spec, design, review, audit, RED, GREEN, or Direct Build worker returns a result
- **THEN** it saves it into the file its coordinator named, and the coordinator receives it with that worker's `--command` before reading any field

#### Scenario: The explore Direct Build route keeps its report directories in the store

- **WHEN** the Direct Build route of `/sai-explore` opens a worker's report directory
- **THEN** it records the directory in `direct-build-run@1`, while `/sai-direct-build` keeps it in the conversation

### Requirement: Reports follow one closed schema

A report SHALL be YAML or JSON closed to a `status` of `completed`, `failed`, or `cancelled` with `summary` and `changed_files`, or a `status` of `needs_input` that also carries one `question` and its `options` (`{label, value}` items). A `completed` report MAY carry an `outcome`, restricted to the values the validator admits for the named command. A terminal report MAY carry only the role fields its command's row of the role-field table lists, each with its declared type, and SHALL carry every role field that row requires on its status; a role field SHALL NOT replace a schema field. A key that is neither a schema field nor a role field of the command, and a key of the other report kind (`event` in a terminal report, `status` in a progress report), SHALL make the report invalid. The batch `questions` form of `needs_input` SHALL NOT exist, while the integer `counts.questions` of a review report stays valid. A step that cannot finish SHALL report `failed` with its reason. A report using the retired `done`, `blocked`, `step-done`, `question`, `notice`, or `conflict_detected` vocabularies SHALL be an invalid report, and a result carried inline in a message instead of in the named file is no report. Messages outside the schema SHALL keep their form: the wake and stop literals, the closing line, and every `budget-*` helper result.

#### Scenario: A retired status is invalid

- **WHEN** a worker saves a report with `status: blocked`
- **THEN** the validator rejects it as `report-invalid` and the coordinator does not act on any of its fields

#### Scenario: An inline result is invalid

- **WHEN** a worker returns its result inline and the expected file is missing
- **THEN** `receive` answers `report-invalid` and the coordinator acts on no field of the message

#### Scenario: A role field of the wrong type is invalid

- **WHEN** a `completed` report validated with `--command review` carries `review_path: 42` or `counts: nope`
- **THEN** the validator rejects it and the coordinator reads no field from it

#### Scenario: An unknown or cross-kind key is invalid

- **WHEN** a terminal report carries a key absent from its command's row, or carries `event`
- **THEN** the validator rejects it and the coordinator handles it with the invalid-report recovery

#### Scenario: The batch questions form is invalid

- **WHEN** a `needs_input` report carries a `questions` list
- **THEN** the validator rejects it as an unknown key

### Requirement: The coordinator validates every report before reading it

The coordinator SHALL receive every report with `subagent-reports.js receive`, which validates it with `worker-report-validator.js`, before it reads any field. When the tool cannot be resolved per `sai/policies/tool-resolution.md`, the run SHALL stop on that obstacle and the coordinator SHALL NOT interpret the report by reading it.

#### Scenario: The validator cannot be resolved

- **WHEN** no `subagent-reports.js` candidate exists for a report that arrived
- **THEN** the run stops on that obstacle without reading the report file

### Requirement: Invalid reports reuse the obstacle budget

An invalid report SHALL be an obstacle of the step under `sai/policies/obstacle-escalation.md`, with its budget of 3 attempts and no new budget. The first invalid report, a missing expected file included, SHALL go back to the same worker with the validator's errors, as a request for the report of the work already done that performs no work again; a second consecutive invalid report from that worker, or a dead worker (§ Watch of `sai/policies/subagent-coordinator.md`), SHALL be replaced by a new worker in a new directory with a coordinator-written hand-over. Each SHALL count as one attempt, and the exhausted budget SHALL escalate as that policy says.

#### Scenario: Two consecutive invalid reports

- **WHEN** a worker's report is invalid and its corrected report is invalid again
- **THEN** the coordinator first returns the validator's errors to the same worker, then replaces it, spending one obstacle attempt each time

### Requirement: Progress reports carry completed plan steps

A progress report SHALL be YAML or JSON with exactly `event: progress`, `step_ids` (the plan ids the message completed, in plan order), and `changed_files`, never a terminal result. A worker SHALL save a progress report like any other report, into the file the coordinator named for that message; the file name carries no kind. `receive` and `sai-state emit --progress` SHALL read the kind from the content: `event` makes a progress report, `status` a terminal report validated with `--command`, and a payload with both keys or neither SHALL be invalid. A progress report that `receive` accepted SHALL advance the worker's step machine through `sai-state emit <id> <machine> --progress --report-dir <dir> --report-file <expected file>`, after which the coordinator sends the next `Active step` pointer.

#### Scenario: A payload with both kinds is invalid

- **WHEN** an expected file carries both `event: progress` and a `status`
- **THEN** `receive` answers `report-invalid` and the coordinator reads no field of it

#### Scenario: A progress report advances the machine

- **WHEN** the review or audit coordinator receives an accepted progress report
- **THEN** it passes the same file to `sai-state emit --progress` in reference mode and then sends the next pointer

### Requirement: Terminal validation names its command

A terminal report SHALL be validated with `--command <command>`, whose role-field table closes the report's shape: `validate --kind terminal` without it, or with an unknown command, SHALL be a usage error (exit 2), and a terminal payload validated without `--kind` and without `--command` SHALL be invalid. A progress validation SHALL take no `--command`.

#### Scenario: A terminal validation without a command

- **WHEN** a caller runs `validate --kind terminal` with no `--command`
- **THEN** the validator exits 2 as a usage error

#### Scenario: A progress validation without a command

- **WHEN** a caller validates a progress payload with no `--command`
- **THEN** the validator validates the report normally

### Requirement: The role-field table is single-sourced in the validator

`sai/tools/worker-report-validator.js` SHALL hold the per-command role-field table (`COMMAND_FIELDS`, beside `COMMAND_OUTCOMES`) for every `--command` value, `direct-build` and `merge` included, with each field's type and the statuses that must or may carry it, and its `validate --help` SHALL print the closed base schema and every command's role fields from that table. The failure fields `failure_class` and `unrecoverable` SHALL exist only on the `failed` reports of `archive`, `backfill`, and `direct-build`, and SHALL be required there when the report carries `resolved_change_name`. No policy SHALL restate the table, and a test SHALL check that the help names every role field of the table.

#### Scenario: The help and the table agree

- **WHEN** the test suite runs
- **THEN** it fails if a role field of `COMMAND_FIELDS` is missing from the validator's help

#### Scenario: Failure fields outside a failed report are invalid

- **WHEN** a `completed` backfill report carries `failure_class`
- **THEN** the validator rejects it

# direct-build-implementer-start-facade Specification

## Purpose

TBD - created by archiving change direct-build-implementer-start-facade. Update Purpose after archive.

## Requirements

### Requirement: Prepare verifies the change document before opening the run

The `prepare` subcommand of `sai/tools/direct-build.js` SHALL export the named block for explore, verify the exported or supplied pair with `change-document.js verify-file` before opening the run, and refuse with reason `DOCUMENT_VERIFICATION_FAILED` at step `verify-file` when the file or its hash does not verify.

#### Scenario: Export fails
- **WHEN** the explore block is missing or cannot be exported
- **THEN** `prepare` reports `BLOCK_NOT_FOUND` or `BLOCK_EXPORT_FAILED` respectively at step `export` as force majeure, without creating a run directory or emitting `start`

#### Scenario: Hash mismatch refuses prepare
- **WHEN** `prepare` receives a `document_file` whose SHA-256 does not match the `document_hash`
- **THEN** it exits 1 with `reason` `DOCUMENT_VERIFICATION_FAILED`, emits no `start` event, and creates no run directory

### Requirement: Prepare reports the expert answer or the need for the expert question

`/sai-direct-build` SHALL supply the answer resolved by its Start round to `prepare` and SHALL NOT ask again at launch. The `prepare` subcommand SHALL reuse an already resolved expert answer, otherwise return the `expert.build` value of the project settings or `needs: expert-question` when that setting is absent or invalid.

#### Scenario: Absent expert setting
- **WHEN** `prepare` has no held answer and the `expert.build` setting is absent
- **THEN** its result carries `needs: expert-question` and no `expert` value, and standalone Direct Build stops rather than asking again before `launch`

### Requirement: Launch refuses to run without the run directory of prepare

The `launch` subcommand SHALL use the running slice's stored directory for explore or require the `run_dir` returned by `prepare` without a session, and SHALL re-verify the document before taking snapshots.

#### Scenario: Missing run directory
- **WHEN** standalone `launch` is invoked without a `run_dir` value, or with a `run_dir` that does not exist
- **THEN** it exits 2 with a usage error and runs no step

### Requirement: Explore requires the current slice's assignment

Each `start` SHALL clear `assignment`. Both explore `launch` and the `build-implement` checkpoint SHALL refuse to advance until `done` (verified fulfillment), `skipped` (explicit skip of a requested assignment), or `n/a` (no item or no assignment requested) is recorded. After assignment, `launch` SHALL record `expert_answer` and the checkpoint before dispatch.

#### Scenario: Uncertain assignment on an automatic slice
- **WHEN** `apply-assignment` returns `uncertain` on an `auto_continue` slice
- **THEN** assignment stays pending and creation is blocked until a `verify_only` retry confirms fulfillment or the user explicitly skips and the outcome is recorded

### Requirement: Launch writes the creation message before the final guard snapshot

The `launch` subcommand SHALL write the implementer creation message to a file in the report directory, SHALL return `run_dir`, `report_dir`, `report_file`, `route`, and the message, and SHALL take the no-commit-guard snapshot as its last action.

#### Scenario: Successful launch
- **WHEN** `launch` completes all its steps for an explore slice
- **THEN** it exits 0 with the JSON result, and the creation message is written to `message-1.txt` in the report directory before the guard snapshot is taken

#### Scenario: Warming depends on the selected route
- **WHEN** `launch` composes the implementer message
- **THEN** it includes the switch only on a native route with warming on, and the dispatcher sends the message without consulting the warming policy

### Requirement: Prepare and launch are safe to retry

The `prepare` and `launch` subcommands SHALL skip each step whose fact the store already holds, SHALL keep the stored `base_sha` and `slice_snapshot`, and SHALL retake only the no-commit-guard snapshot on a retry of the same attempt.

#### Scenario: Retry after a partial failure
- **WHEN** `launch` runs again after a failure that followed the run directory and the `start` event
- **THEN** it does not emit a second `start` event, keeps the stored `base_sha` and `slice_snapshot`, and retakes only the no-commit-guard snapshot

#### Scenario: Standalone retry versus restart
- **WHEN** standalone `launch` fails after completing some steps
- **THEN** retrying with the same run directory preserves completed references, while a restart or another slice uses a fresh directory and references

### Requirement: Without a session the facade emits nothing and requires no assignment

When the input holds `document_file` and `document_hash` and no `session`, the facade SHALL export no block, SHALL emit no store event, and SHALL NOT require an assignment record.

#### Scenario: Direct Build without a store
- **WHEN** `prepare` or `launch` receives a verified `document_file` and `document_hash` pair with no `session`
- **THEN** it returns the same JSON shape, emits no event, and does not refuse for a missing assignment

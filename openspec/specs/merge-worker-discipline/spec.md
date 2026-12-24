# merge-worker-discipline Specification

## Purpose
Defines the merge worker's closed read list, its summary language before and after the working-language hand-off, and its reuse of settled read-only checks.

## Requirements

### Requirement: Settled read-only checks are not repeated in the same stretch

The merge worker SHALL NOT repeat a read-only check with a definitive answer while its dependencies remain valid, including across stretches. It SHALL use retained mechanical receipts instead of deriving their facts again and SHALL verify receipt validity before reuse. Writes, Git operations, new conflicts, and other state changes SHALL invalidate only receipts whose dependencies changed. Unverifiable or stale evidence SHALL be recollected; immutable captured provenance SHALL remain historical evidence after launch rather than being replaced with current SHAs. Retained semantic analysis SHALL be updated only for new context or changed evidence.

#### Scenario: Definitive single-file result is reused

- **WHEN** a read-only check such as a no-collision determination has a definitive answer earlier in the same stretch
- **THEN** the worker reuses that answer without re-reading, re-scanning, or re-deliberating it

#### Scenario: Valid receipt survives a continuation

- **WHEN** a later stretch needs a fact and its recorded dependencies still match
- **THEN** the worker reuses the retained result without repeating collection or settled semantic deliberation

#### Scenario: Unrelated changes do not invalidate settled metadata

- **WHEN** a repository change leaves the dependencies of a suite-detection receipt unchanged
- **THEN** the receipt remains reusable and only affected facts are recollected

#### Scenario: Stale evidence is not reused

- **WHEN** receipt validity cannot be verified or a recorded dependency changed
- **THEN** the worker recollects the affected fact rather than assuming its earlier result remains true

### Requirement: One standalone merge worker serves the run

The merge worker SHALL keep the name `sai-merge-worker` and its worker-matrix key, and `merge` SHALL be listed in `STANDALONE_PHASES` of `bin/worker-matrix.js` so that its binding renders from the standalone worker template on both harnesses. One integrator SHALL serve the launch, clean or conflicted, through finalization. A fresh reviewer SHALL review once. The creation message SHALL carry the first task without an `event: ready`. The worker SHALL load `subagent-worker` through the template, `code-quality-priority-stack` before authoring code, and `test-execution` for verification, resolve `merge.js` by fetch in path mode and dispatch no subagent.

#### Scenario: The task arrives with the creation

- **WHEN** the coordinator creates the merge worker
- **THEN** the creation message carries the `--report-dir` line and the first brief, and the worker returns no ready payload

### Requirement: Merge worker reports are run-directory files

The merge worker SHALL save each report as `sai/policies/subagent-worker.md` says: it SHALL write the report to a draft file, save it with `subagent-reports.js put --exclusive --command merge` into the file the coordinator named for that message, correcting the draft and saving it again when `put` answers `outcome: report-invalid`, and end its turn with a closing line, with no raw output, file contents, or logs. Every report SHALL follow the closed schema of `worker-report-validator.js validate --help`: `status` `completed`, `failed`, or `cancelled`, with `summary`, `changed_files`, and the role fields that `sai/commands/merge/worker.md` § Reports names. A report SHALL carry no time field and no `warming` field. When something stops the worker, it SHALL return a `failed` report naming the blocker and the affected path in `summary`, and SHALL ask the user nothing. A report with `status` `done`, `blocked`, or `escalate`, and a message that carries its result inline, SHALL be an invalid report.

#### Scenario: Final message is only the path

- **WHEN** the worker finishes a phase
- **THEN** its final message is a closing line, and the coordinator receives the expected file with `--command merge` before it reads any field

#### Scenario: A blocker is a failed report

- **WHEN** the bundle or snapshot of a stop cannot be read
- **THEN** the worker saves a `failed` report with the blocker and the affected path in `summary`, and a report that uses `blocked` instead is invalid

### Requirement: Merge worker decides by commit intent

The merge worker SHALL resolve every conflict it receives by commit intent, judged from each side's commits, and SHALL keep declared rules (governing specs, ADRs, and DDRs), facts, and labelled inferences apart, with declared rules outranking inferred objectives. It SHALL map git stages to branches by method (for `merge`, stage 2 is the current branch and stage 3 the selected branch; for `rebase` and `rebase-squash`, stage 2 is the selected branch and stage 3 the current branch's replayed commit) and SHALL describe each choice by branch and behavior. When commit intent cannot decide between two sides, the escalation report SHALL be `completed` with a non-empty `escalations` list giving what each side does, what each choice gives up, and a recommendation, and SHALL NOT pick; the `escalations` list, not the status, SHALL tell the coordinator to escalate.

#### Scenario: Incompatible sides are escalated

- **WHEN** both sides change the same behavior incompatibly and no rule or evidence prefers one
- **THEN** the escalation report has `status: completed` and lists that conflict in a non-empty `escalations` list instead of choosing a side

### Requirement: Replacement merge worker starts from a hand-over file

A replacement merge worker SHALL be created with a message that names the hand-over file, and SHALL read the hand-over file the coordinator wrote in the run directory before anything else. The hand-over file SHALL hold the method, branch, provenance, current stop with its record and hash, the reports and decisions so far, the files already written, and the symptom, and the files it names SHALL be the replacement's only history. The old worker's history SHALL never be forwarded.

#### Scenario: Replacement resumes from the hand-over

- **WHEN** a worker is replaced during a conflict stop
- **THEN** the new worker reads `handover-{k}.md` and continues from the files it names

### Requirement: Merge worker phase messages

The creation message of a merge worker or replacement SHALL open with `--report-dir <path>` for the worker's lifetime. Each message SHALL give the phase (integration, review, review findings, verify, test failures or finalize), method, provenance file, run directory, pre-launch `HEAD` and expected report file. A message with findings or failing tests SHALL carry the list to correct, and a message without a new phase SHALL repeat the last phase with the listed answers. The worker SHALL save the report of each phase in its expected file, and it SHALL correct only the listed items of a fix message. A completed green full-suite report MAY include `full_suite_tree`, the full Git tree hash of the tested index, only without unstaged or untracked changes.

#### Scenario: Fix round keeps the phase

- **WHEN** the worker receives a message with findings and no new phase
- **THEN** it corrects exactly the listed items within the current phase

#### Scenario: The report directory arrives once

- **WHEN** the coordinator creates a new or replacement merge worker with its first brief
- **THEN** the creation message opens with `--report-dir <path>` and later messages carry only the phase and brief

### Requirement: Merge worker writes under its authority

The integrator SHALL use its file-write tool and only authorized git mutations: staging owned changes, `git rm -- <path>` to preserve a deletion, whole-side checkout, `git mv` and reference edits for collisions, `GIT_EDITOR=true git rebase --continue`, the merge commit or one additional post-rebase correction commit with `git commit -F <file>` outside the repository. It SHALL never push, amend, force, bypass hooks, manipulate stashes, abort or change git config. The reviewer SHALL use read-only git and write only external evidence and reports. Each report SHALL list every changed repository file in `changed_files`.

#### Scenario: Reviewer writes nothing

- **WHEN** the merge worker runs in reviewer mode
- **THEN** it writes no repository file and reports only its findings

#### Scenario: Integrator stages what it resolved

- **WHEN** the integrator resolves a conflicted file
- **THEN** it stages that file, lists it in `changed_files`, and runs no push or amend

# plan-segment-cycle Specification

## Purpose
The plan segment cycle governs the spec and design segments inside `/sai-plan`: run state, worker lifetime and reports, answers to worker questions, mechanical checks, obstacles, resumption, and close.

## Requirements

### Requirement: Plan run state lives in plan-run@1 and a private run directory

The segment cycle (`sai/commands/plan/cycle.md`) SHALL keep its run state in the `plan-run@1` machine, built on the shared run core, with the segments `spec` and `design` and the events `start`, `segment-start`, `segment-done`, `attempt`, `escalate`, `answer`, `record`, `handoff`, `handoff-received`, `publication`, `close`, and `status`. The machine SHALL accept worker handle records as in `implement-run@1` and retain the hand-off path until receipt. Free text (assumptions, reports, findings, baselines, hand-over files) SHALL live in the private run directory outside the repository. The `/sai-plan` coordinator alone SHALL open and close the single-writer session keyed `plan-{name}`; its internal segments SHALL use that session for segment progress and reset their own step machines at segment start. `implement-run@1` SHALL keep its behavior.

On Claude Code and opencode, Plan SHALL open a run with one `sai-state plan-open --name <name> --harness <claude|opencode> --cwd <project-root>` call. The tool SHALL validate the name and harness before writing, use the existing session and transition infrastructure, enforce the authorized harness temporary root, and return the session and state needed to continue with mode `fresh` or `recovered`. The tool SHALL own opening side effects outside `plan-run@1`. For an idle, completed, or stopped session it SHALL create a private run directory, start the run, open and record a private report directory, attempt separate optional research setup, and capture the initial Git `HEAD` in the run's `base.txt`.

The shared run core SHALL offer the `publication` event only to a machine built with `publication: true`. Such a machine SHALL hold a `publication` state field, `''` until answered, SHALL accept `publication` with a value from the machine's own `publicationAnswers` list only while the run is running, SHALL let a later explicit value replace the recorded one, and SHALL return the field in its `run` view. `implement-run@1` SHALL declare `['yes', 'no', 'draft']` and `plan-run@1` SHALL declare `['yes', 'no']`, so `implement-run@1` accepts `draft` while `plan-run@1` rejects it. `plan-run@1` SHALL be built with `publication: true`.

#### Scenario: a fresh run opens a private run directory

- **WHEN** `/sai-plan` opens an idle, completed, or stopped session
- **THEN** `plan-open` returns `fresh` with the `plan-{name}` session and its started state, including the new private run directory and recorded report directory, and `base.txt` contains the initial Git `HEAD`

#### Scenario: plan-run@1 is registered

- **WHEN** `sai-state/registry.js` is loaded
- **THEN** `plan-run@1` is registered and `implement-run@1` keeps its id, events, and behavior

#### Scenario: an active run cannot be opened safely

- **WHEN** an active run's directory is missing or outside the current harness's authorized SAI temp root, the owning Git worktree differs or cannot be verified, or the CLI or state read is unavailable
- **THEN** the coordinator reports the cause and stops before dispatch without abandoning the active state, reading or removing a foreign directory, inventing a base, or opening the run manually

#### Scenario: the publication answer is recorded

- **WHEN** a running `plan-run@1` receives `publication` with `value` `yes`
- **THEN** the `run` view returns `publication: yes`, and a later `publication` with `value` `no` replaces it

#### Scenario: an invalid publication answer is rejected

- **WHEN** a running `plan-run@1` receives `publication` with a value other than `yes` or `no`, or a run that is not running receives it
- **THEN** the event is rejected and the recorded answer is unchanged

#### Scenario: each machine declares its own publication answers

- **WHEN** `implement-run@1` receives `publication` with `value` `draft` and `plan-run@1` receives `publication` with `value` `draft`
- **THEN** `implement-run@1` records `draft` in its run view and `plan-run@1` rejects the event with `publication must be yes or no`

#### Scenario: Pending hand-off survives recovery

- **WHEN** a run resumes after handoff but before handoff-received
- **THEN** the successor receives the recorded path and is registered with reason rotate before receipt clears it

### Requirement: The Plan run closes through its own deterministic tool

`sai-state plan-close` SHALL be the counterpart of `plan-open` and the single owner of a Plan run's closure and cleanup. Plan SHALL supply the change name, harness, project root, the run directory `plan-open` returned, and one outcome: `completed`, `stopped`, `escalated`, or `document-rejected`. Before the tool runs, Plan SHALL consume the reports and final proof, record change telemetry, and finish any authorized publication. After the tool confirms the close, Plan SHALL print its closing report.

The tool SHALL emit the run's close event and then follow one outcome matrix: `completed` removes the directories the run recorded and closes the session; `stopped` keeps the directories, resets the step machines, and closes the session; `escalated` keeps the directories and the session, so a pending question can be asked again; `document-rejected` behaves as `stopped` and removes the directories only for a fresh opening that dispatched nothing. It SHALL reset the step machines on completion and stop, SHALL remove only directories the run recorded under the harness temporary root, and SHALL report every cleanup or session failure as residue without failing the plan or changing its outcome. It SHALL refuse a run directory that the session does not record, a run of another worktree, and a session with no started run, and it SHALL remove nothing before the close event is confirmed. An opening failure SHALL leave nothing to close, so it SHALL grant no authority over an existing session.

#### Scenario: a completed run is cleaned from one call

- **WHEN** a plan run completes and its reports, telemetry, and any authorized publication are done
- **THEN** one `plan-close` call emits `close` with `completed`, removes the run's run, report, and research directories, resets the step machines, and closes the `plan-{name}` session

#### Scenario: a stopped run keeps its directories

- **WHEN** a plan run stops on an exhausted obstacle budget
- **THEN** `plan-close` records `stopped`, keeps the run, report, and research directories, resets the step machines, and closes the session

#### Scenario: a pending escalation keeps the session

- **WHEN** a plan run ends with an unanswered escalation
- **THEN** `plan-close` records `escalated`, removes nothing, and keeps the session so the question can be asked again

#### Scenario: a rejected document is cleaned only when nothing was dispatched

- **WHEN** the spec segment rejects its document before any dispatch in a run opened `fresh`
- **THEN** `plan-close` with `document-rejected` records `stopped` and removes the run directories, while a recovered opening or a run that recorded any work keeps them

#### Scenario: a mismatched run directory closes nothing

- **WHEN** `plan-close` receives a run directory that the session does not record
- **THEN** it refuses with an error, removes nothing, and leaves the session as it was

### Requirement: Segment workers are standalone and report through a file

Each segment SHALL create each worker once (including any Plan RED successor), with its first task in the creation message, which opens with the `--report-dir` and `--report-file` envelope lines; the worker SHALL return no `event: ready`. The worker SHALL be continued with `SendMessage` on Claude Code and with `subagent` carrying the same `agent` used at creation, the captured `sessionID`, and `background: true` on opencode. The spec worker SHALL be `sai-1-spec-proposal-worker` and the design worker SHALL be `sai-2-design-worker`, with bindings rendered from the standalone binding template. Both workers SHALL follow `sai/policies/subagent-worker.md`: each message opens with `--report-dir <report directory>` and `--report-file {segment}-{k}.yaml`, and the worker SHALL save every response, a question included, into that file with `subagent-reports.js put --exclusive --command <spec|design>`, which validates the draft before it writes, and end its turn with a closing line. On each handback the coordinator SHALL run `subagent-reports.js receive --dir <report directory> --path <expected file> --command <spec|design>` before it reads any field (the plan RED of the design segment with `--command implement`), SHALL act on the accepted `validation.payload` without reading the file again, and SHALL record the accepted path. A result carried inline is no report: a missing expected file is an invalid report. When the tool cannot be resolved, the run SHALL stop on that obstacle without interpreting the report. The worker SHALL run no git command that changes the repository.

Each producer SHALL run the validations and checks that apply to its own work and SHALL deliver mechanically verifiable proof: the command it ran, its outcome, the evidence, and the inputs the proof belongs to. The coordinator SHALL verify that evidence against the accepted report and the current tree, SHALL check scope, and SHALL independently run only what the proof cannot establish reliably. A receipt hash SHALL authenticate the content of the report, never the execution it describes. A report whose proof is missing, stale, or insufficient SHALL NOT pass a gate. A completed report without receipts SHALL be accepted and handled as `plan-receipt-recovery` defines: one request to the same producer when its step has checks, then the coordinator's own run of each check still without a receipt, which SHALL be the evidence that passes the gate.

#### Scenario: the worker returns only its report path

- **WHEN** a segment worker completes a step
- **THEN** it saves the report into the file the message names and ends with a closing line, and the coordinator receives the expected file, acts on the accepted payload, and records the path

#### Scenario: a valid receipt does not prove the checks ran

- **WHEN** an accepted report's proof names no command, result, or input binding for a check the run requires
- **THEN** the coordinator does not accept the claim and runs that check itself or requires the producer's proof

#### Scenario: a report without receipts is recovered, not refused

- **WHEN** an accepted completed report of a step with checks carries no receipts
- **THEN** the coordinator recovers them as `plan-receipt-recovery` defines and the segment closes only on verified receipts or on the coordinator's own passing run

### Requirement: The coordinator answers worker questions as assumptions

A worker report with `status: needs_input` SHALL be answered by the coordinator. When the change document, original feedback, change artifacts, or repository answers the question, the coordinator SHALL give that answer, append the question, answer and source to `assumptions.md` in the run directory, and continue the worker with the answer alone. When no source answers it and the answer would not change the artifacts, the coordinator SHALL choose the most conservative reading and record `judgment` as its source. When it would change the artifacts, the coordinator SHALL escalate through the native picker. Assumptions SHALL stay out of the repository; the closing report SHALL carry material assumptions.

#### Scenario: a question answered by the input becomes an assumption

- **WHEN** a spec worker asks a question that the change document or original feedback answers
- **THEN** the coordinator answers it, records the source in `assumptions.md`, and asks the user nothing

#### Scenario: an unanswerable artifact-changing question escalates

- **WHEN** a worker asks a question that neither the input, the artifacts, nor the repository answers and whose answer would change the artifacts
- **THEN** the coordinator escalates it through the native picker with the worker's options as the ways to continue

### Requirement: Mechanical checks are producer proof, obstacles when they fail

Each segment SHALL require the proof of its producer for the checks that apply to its work: Spec for its OpenSpec validation, delta headers, and cited paths; Design for its manifest and consistency; the plan RED for its test execution, expected assertion failures, guards, and scenario coverage; and Design for the integrated final result under `expert=no`. The coordinator SHALL verify the delivered evidence and SHALL run a check itself only when the proof cannot be established reliably. A no-change completion SHALL still run the applicable checks. A failing check SHALL be an obstacle of the segment with a budget of 3 attempts, never a review finding, and the segment SHALL NOT close while a check fails. A check whose tool cannot be resolved SHALL be reported as skipped and SHALL NOT stop the run, except a failed integrated final check under `expert=no`, which SHALL stop the run at once.

#### Scenario: a failing check blocks the segment close

- **WHEN** Spec's validation of the change fails after the last step
- **THEN** the coordinator sends the failing lines to the worker as an attempt and does not close the segment until the check passes

#### Scenario: a no-change segment still checks

- **WHEN** a worker reports `completed` with no changed file
- **THEN** the applicable checks still run or their proof is still verified before the segment closes

#### Scenario: a check the proof cannot establish is rerun

- **WHEN** a report claims a passing check without evidence bound to the current inputs
- **THEN** the coordinator runs that check independently before accepting it

### Requirement: A segment runs no review round of its own

A segment SHALL NOT run a review round: the whole-plan review is the single expert agent pass of the plan stage, run after both segments, and the segment cards' review criteria are the criteria that pass applies to each segment's artifacts. Open findings of that pass SHALL be written to the run directory's review files and `findings.md`, listed in the closing report, and SHALL NOT stop the run or escalate. Scope observations SHALL be neither fixed nor recorded as pending findings.

#### Scenario: no segment review round runs

- **WHEN** a spec or design segment completes its last step and its checks pass
- **THEN** the segment emits `segment-done` without a review round, and the whole-plan review happens only in the plan stage

#### Scenario: findings left after the last pass are pending

- **WHEN** the last substantive expert pass still reports an open finding
- **THEN** the finding is recorded as pending and listed in the closing report

### Requirement: Only the Plan coordinator commits plan paths locally

The internal segments SHALL leave their paths on disk for the Plan coordinator, which owns the plan stage's local Git operations. Before the first dispatch, the coordinator SHALL record the run's dirty baseline with the `plan-git.js` tool and SHALL keep it across recovery. That tool SHALL own path eligibility and protection, the conditional temporary checkpoint, out-of-scope detection after every expert intervention, and final consolidation, and Plan SHALL consume its verdicts instead of assembling Git commands itself.

The tool SHALL stage only eligible, non-ignored plan paths owned by the run, without force-adding, SHALL protect ignored, pre-dirty, unrelated staged, unstaged, and untracked work, except that the root `SAI_LEARNINGS.md` with its pending change (an edit, a creation, or a deletion) SHALL join the consolidated commit even when the pre-dirty baseline protects it, SHALL include the run's eligible new test files, SHALL consolidate only proven run-owned temporary commits against the recorded base, and SHALL make no empty commit. Unrelated work SHALL stay unstaged. No segment SHALL push; publication requires the coordinator's separately authorized publication choice. The tool SHALL perform no remote operation.

#### Scenario: an ignored change directory leaves no commit

- **WHEN** all plan paths are ignored by the repository
- **THEN** the Plan coordinator makes no plan commit and reports that the paths are ignored

#### Scenario: unrelated work survives the plan commit

- **WHEN** the working tree holds a staged unrelated file and an untracked unrelated file before the plan stage
- **THEN** the plan commit includes neither of them and leaves both as they were

#### Scenario: only proven temporary commits are consolidated

- **WHEN** the run holds a temporary commit that its own records do not establish as run-owned
- **THEN** the final step does not consolidate that commit and reports why

#### Scenario: pending learnings join the plan commit

- **WHEN** the root `SAI_LEARNINGS.md` has a pending change and the dirty baseline protects it before the plan stage
- **THEN** the plan commit includes that pending change and no other pre-dirty path

### Requirement: Obstacles spend a budget of three attempts and then escalate

An obstacle (a failing check, a report that does not validate or cannot be read, a silent or drifting worker, a failing tool) SHALL have a budget of 3 attempts, each with an approach different from the previous one: a corrected instruction, a mechanical repair that adds, removes, or rewrites no content, or a new worker that receives a hand-over file `handover-{segment}-{k}.md` in the run directory instead of the old worker's history. A report that does not validate SHALL be the obstacle `report-{k}`: the first invalid report SHALL go back to the same worker with the validator's errors, and a second consecutive invalid report from that worker SHALL replace it. A hung, drifting, or unreadable worker SHALL be asked again first and then replaced, each counting as an attempt. An exhausted budget, an unanswerable artifact-changing question, an operation that needs human authorization, or foreign work in a commit path SHALL escalate at once through the native picker with coordinator-written options, one of which stops the run; a `continue` answer SHALL reset that obstacle's counter.

#### Scenario: an unreadable report leads to a replacement worker

- **WHEN** a worker's report stays unreadable after it was asked again
- **THEN** the coordinator replaces it with a new worker that receives a hand-over file, and both responses count as attempts of the obstacle

#### Scenario: a second consecutive invalid report replaces the worker

- **WHEN** a spec worker's report fails validation, the coordinator returns the validator's errors to it, and its next report fails validation too
- **THEN** the coordinator replaces the worker with a new one whose creation message opens with the recorded `--report-dir` line, and both reports count as attempts of the `report-{k}` obstacle

### Requirement: An interrupted plan run is taken up, and every invocation runs every segment

When `plan-open` finds a recoverable `running` or `escalated` run, it SHALL return `recovered` and preserve its directory, original `base.txt`, recorded dirty baseline, temporary commits, records, and answers. It SHALL preserve usable report and research directories, with report replacement governed by the report directory requirement. A new invocation SHALL run spec, design, and applicable plan RED in order, and then the plan stage; `segment-start` SHALL clear the completion of that segment and of every later one and the `expert_checkpoint`, so stale progress never skips revised work. A run started under an earlier session key SHALL NOT resume.

After context compaction inside the same invocation, the coordinator SHALL use the run state, referenced files, on-disk artifacts, and Git history to continue pending work without replaying accepted steps or side effects. A lost worker SHALL be replaced by a new worker whose creation message carries its hand-over file, without spending an attempt, and a pending escalation SHALL be asked again. The existing `run-state.md` fallback SHALL remain available for failed later emits once a run directory exists.

#### Scenario: a new invocation on an interrupted run revises both segments

- **WHEN** a new `/sai-plan {name}` finds the run of an earlier invocation interrupted after its spec segment completed
- **THEN** it keeps that run's base and answers, and runs the spec segment, the design segment, and the plan stage again

### Requirement: The plan run persists nothing beyond its artifacts and commits

At close, `plan-close` SHALL own the removal: a completed run SHALL remove its run directory and recorded transfer directories as the closure requirement states, while a stopped or blocked run, and an unanswered escalation, SHALL keep them. No file in the change or the repository SHALL record the assumptions, the pending findings, or the scope observations; the found and pending finding counts that the optional `telemetry.md` records are not findings and are exempt. The closing report SHALL always list the assumptions and the pending findings, saying explicitly when there are none.

#### Scenario: a completed run leaves no run directory

- **WHEN** a plan run completes and its reports have been read
- **THEN** the run directory is removed and the closing report lists the assumptions and pending findings or says there are none

#### Scenario: telemetry records counts, not findings

- **WHEN** a plan run with change telemetry enabled closes
- **THEN** `telemetry.md` carries only the found and pending finding counts per severity, and no finding text, assumption, or scope observation

### Requirement: The plan stage is the only whole-plan review surface

`sai/policies/artifact-review-contract.md` SHALL classify the corrections of the plan stage's expert agent pass as findings of the whole plan, and SHALL name no review round of a spec or design segment, no worker-owned planning review loop, and no supervised in-session round. Scope observations SHALL stay outside the findings of that pass.

#### Scenario: the contract names the plan-stage review

- **WHEN** the surface enumeration of `sai/policies/artifact-review-contract.md` is read
- **THEN** it names the plan stage's whole-plan expert pass and no plan-segment review loop

### Requirement: The plan run opens one report directory and reuses it

`plan-open` SHALL open the report directory of a fresh run with `subagent-reports.js open --harness <claude|opencode>` after starting the run and SHALL record the returned path in `plan-run@1` as a `record` of kind `report-dir`; the machine SHALL admit that record kind. If report opening fails after a fresh start, the tool SHALL close the run with outcome `stopped` before removing the newly created private run directory. The coordinator SHALL report the cause and end before dispatch. The creation message of a worker, a replacement included, SHALL open with the line `--report-dir <report directory>`, and no later message to that worker SHALL carry it. `plan-open` on recovery, and the coordinator when replacing a lost worker after compaction, SHALL reuse the recorded report directory while usable or open and record a replacement when it is gone. `plan-close` SHALL close the report directory for a completed run, after the last report is validated and handled; a stopped run, a blocked run, and an unanswered escalation SHALL keep it.

#### Scenario: a fresh run records its report directory

- **WHEN** `/sai-plan` starts a fresh run of a change
- **THEN** it opens a report directory with `subagent-reports.js open`, emits `record` (`report-dir`) with the returned path, and the creation message of the spec worker opens with `--report-dir <that path>`

#### Scenario: a replacement worker reuses the report directory

- **WHEN** the coordinator replaces a design worker during a run whose report directory still exists
- **THEN** the replacement's creation message opens with the same `--report-dir` line the run recorded

#### Scenario: a stopped run keeps its report directory

- **WHEN** a plan run stops on an exhausted obstacle budget
- **THEN** the run keeps both its run directory and its report directory

#### Scenario: a fresh report directory cannot be opened

- **WHEN** `plan-open` starts a fresh run but fails to open its report directory
- **THEN** it closes the run as stopped before cleaning its new run directory, and the coordinator reports the failure and dispatches no worker

### Requirement: Spec and design reports use the unified status schema

The spec and design workers SHALL report with a `status` of `completed`, `needs_input`, `failed`, or `cancelled`, and SHALL keep `step_ids`, `warnings`, and `notes` as role fields; the spec worker SHALL also carry `research_files`, a list of `{path, sha256}` content hashes of the saved research files, required on `completed`, and the design worker SHALL carry no such field. A `needs_input` report SHALL add `question` and `options`. `done` and `blocked` SHALL be invalid statuses. A step that cannot finish, a spec defect the design worker cannot patch, and a failed artifact write or verification SHALL report `failed` with the reason. The coordinator SHALL advance the segment's step machine only from the `step_ids` of an accepted report.

#### Scenario: a done status is invalid

- **WHEN** a spec worker saves a report with `status: done`
- **THEN** the validator rejects it with `--command spec` and the coordinator reads no field of it

#### Scenario: a spec defect the design worker cannot patch reports failed

- **WHEN** the design worker meets a contradiction in `proposal.md` or `specs/**` whose correct amendment it cannot determine
- **THEN** it reports `failed`, naming the defect, its location, and that the correction belongs to the spec segment

#### Scenario: accepted step ids advance the machine

- **WHEN** the coordinator accepts a design report whose `step_ids` is not empty
- **THEN** it emits those ids, copied from the accepted payload, to `design-steps@1` and sends the next pointer from the response

#### Scenario: a completed spec report without research_files is invalid

- **WHEN** a spec worker saves a `completed` report that carries no `research_files`
- **THEN** the validator rejects it with `--command spec`, while a `completed` design report without the field is accepted

### Requirement: The plan run hands spec research to design through a research directory

Research the spec worker already did SHALL reach the design segment of the same `/sai-plan` run as pointers to the explorers' original reports, never as a rewrite or summary. On a fresh run, `plan-open` SHALL attempt to open a second private directory with `subagent-reports.js open --harness <claude|opencode>` right after the report directory and record its path on success with a `record` of kind `research-dir`; the machine SHALL list it as `research_dirs` in its run view. When available, the spec brief SHALL name `research_dir: <path>` and the spec watch SHALL list that path among the worker's writable paths. After each accepted `completed` spec report, the coordinator SHALL write that report's `research_files`, copied from the accepted payload, to `research-files.json` in the run directory. Before composing the design brief, it SHALL check each reference with `subagent-reports.js verify` and SHALL put only the valid ones into the brief as `inherited research:` pointers. An unavailable research directory SHALL be omitted from the worker brief. Its absence, or a reference that fails the check, SHALL never stop the run and SHALL spend no attempt: the closing report SHALL carry one line about it and design SHALL research what the lost references covered. `plan-close` SHALL close the research directory together with the report directory for a completed run; a stopped run, a blocked run, and an unanswered escalation SHALL keep it. `/sai-explore`'s research SHALL remain outside this hand-over.

#### Scenario: a plan run records its research directory

- **WHEN** `/sai-plan` starts a fresh run and the research directory opens successfully
- **THEN** it opens the research directory right after the report directory, emits `record` (`research-dir`) with the returned path, and names it as `research_dir` in the spec brief and in the spec watch's writable paths

#### Scenario: an unusable reference costs one closing-report line

- **WHEN** a `research_files` reference is missing, has a different hash, or its research directory is gone before the design brief
- **THEN** the coordinator leaves it out of the design brief, the closing report carries one `Research hand-over:` line, and the run continues

#### Scenario: compaction resumes the hand-over

- **WHEN** the same `/sai-plan` invocation continues after context compaction between spec and design
- **THEN** it reads `research-files.json` from the run directory and checks each reference against the research directory recorded in `research_dirs`

#### Scenario: a completed run closes the research directory

- **WHEN** a `/sai-plan` run that holds a research directory completes
- **THEN** `plan-close` closes the research directory with the report directory, and a stopped run keeps it

### Requirement: The spec worker saves its research for the design segment

The spec worker SHALL open every `budget-explorer` task with `--report-dir <dir>` and a distinct `--report-file`, where `<dir>` is `research_dir` when its brief names it and otherwise a helper directory it opens inside its own report directory, and SHALL read each named file directly. When its brief names `research_dir`, it SHALL keep each saved report without rewriting, summarizing, or re-saving it; a file still missing after one ask is not a research file. It SHALL save its exceptions only, once, when the `research` step ends, as `spec-annotations.md` in the research directory with `subagent-reports.js put --exclusive`, and only when it has at least one entry. Each entry SHALL be one line `<kind> <path>:<line> - <reason>`, with `kind` one of `corrected`, `rejected`, `own-read`, or `gap`; an unannotated citation SHALL mean that spec did not contradict it, not that spec confirmed it. Every `completed` spec report SHALL list in `research_files` the `{path, sha256}` of each saved report, as `subagent-reports.js hash` prints it, and of the annotations file, and every later `completed` report SHALL repeat the whole list unchanged. Without `research_dir`, `research_files` SHALL be an empty list. The annotations write SHALL be the one write the spec worker makes outside its run directory, its report directory, and its helper directory.

#### Scenario: no exception means no annotations file

- **WHEN** the spec worker ends its `research` step with no exception to any explorer report
- **THEN** it saves no `spec-annotations.md`, and `research_files` lists only the explorer reports

#### Scenario: spec lists no research files without a research directory

- **WHEN** the spec segment runs with no `research_dir` in its brief
- **THEN** its explorers save their reports in a helper directory that the spec worker opens and closes itself, and every `completed` spec report carries an empty `research_files` list

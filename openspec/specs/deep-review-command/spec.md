# deep-review-command Specification

## Purpose
Define `/sai-deep-review`, the composition that reviews a change with `/sai-4-review`, runs the recommended audits, and fixes the findings the user selects through a `/sai-3-implement` segment.

## Requirements

### Requirement: /sai-deep-review reviews through /sai-4-review

`/sai-deep-review` SHALL follow `sai/commands/review/coordinator.md` as its first segment, which receives the change resolved at Start, reviews the scope in a fresh `sai-4-review-worker`, regenerates `review.md`, verifies it with `lint.js review-report`, and commits it as a temporary commit of the run. The review segment SHALL fix nothing and SHALL print no report or closing line of its own: the `/sai-deep-review` close carries its counts, report path, and commit state.

#### Scenario: Review segment writes and commits review.md

- **WHEN** `/sai-deep-review {name}` runs on a change with a non-empty diff
- **THEN** the review segment writes `review.md` and commits it as a temporary commit before any audit cycle runs

### Requirement: An empty diff stops the run cleanly

When the review segment's accepted report carries `outcome: no-changes`, `/sai-deep-review` SHALL run no triage, no audit, no Assessment pass, no expert stage, and no fix segment, SHALL say that no review ran because there was nothing to review, SHALL print the unused-options lines, SHALL make no final commit, and SHALL end with exactly `Deep review done.`. That outcome occurs only for a diff scope; with `--full` or `--path` the review reviews the tree or directory and the run continues to the triage. It SHALL read the empty-diff case from that `outcome` field, never from the summary text, and the Error close for a missing or illegible `review.md` SHALL NOT apply to it.

#### Scenario: No changes against the parent branch

- **WHEN** the review segment's accepted report is `completed` with `outcome: no-changes`
- **THEN** the run activates no audit, runs no Assessment pass, starts no fix segment, makes no final commit, and ends with `Deep review done.`

### Requirement: Recommended audits run after the review

After a completed review segment, `/sai-deep-review` SHALL activate the audits whose triage value in `review.md` is exactly `Yes`, on every scope, including `--full` and `--path`, SHALL drop from the activated audits every audit the user did not select at Start (under `--unattended` every activated audit counts as selected), and SHALL run each remaining audit as one cycle of the shared audit coordinator `sai/commands/audit/coordinator.md`, with the change, the audit's options from `invocation.js deep-review`, and the report path `openspec/changes/{name}/{audit}.md`; that coordinator has no start steps of its own and serves only `/sai-deep-review`. It SHALL read the triage values from `lint.js review-report --json`. It SHALL create the activated audit workers in one batch (several `Agent` calls in one turn on Claude Code, several `task` calls on opencode), each creation message carrying that audit's task opened by its cycle's `--report-dir` line, with no ready handshake, and each cycle SHALL keep its own `sai-state` session keyed `{audit}-{name}` and its own `{audit}-steps@1` machine.

#### Scenario: Triage recommends security only

- **WHEN** the triage parse of `review.md` recommends only the security audit and the user selected security
- **THEN** only `sai-5-security-worker` runs and the performance and accessibility reports stay untouched

#### Scenario: Triage activates an unselected audit

- **WHEN** the triage recommends security and performance and the user selected only security
- **THEN** only `sai-5-security-worker` runs and the performance report stays untouched

### Requirement: /sai-deep-review accepts the union of its segments' options

`/sai-deep-review` SHALL parse its arguments once at Start with the read-only `node sai/tools/invocation.js deep-review --cwd <project-root> -- <arguments...>`, which owns the grammar: the union of the segments' options `--full`, `--path`, `--tier`, `--runtime`, `--url`, and `--parent-branch`, plus `--expert [no|auto|ask]`, where a bare `--expert` is `auto` and takes the next token only when it is exactly `no`, `auto`, or `ask`, and the bare flag `--unattended`. Neither `--expert` nor `--unattended` SHALL reach a segment: the tool returns each segment's options in `options_for`, in the order the user wrote them. An unknown option (`--fast-track` included), a second leftover token, a second `--unattended`, an option without its value, or a value outside a declared set SHALL print `Cannot start /sai-deep-review: unknown or malformed argument '{token}'. The parent branch is passed as --parent-branch <branch>.` and end the run before any dispatch, writing nothing.

#### Scenario: Undeclared option

- **WHEN** `/sai-deep-review {name} --unknown` runs
- **THEN** the command stops before any dispatch with the malformed-argument message naming `--unknown`

### Requirement: The parent branch is resolved once at Start

For a diff scope (no `--full`, and no `--path` without `--parent-branch`), `invocation.js deep-review` SHALL resolve the parent branch once, as `change-base.js` does, and SHALL hand it as `--parent-branch <branch>` to the review and to every audit, so the run shares one scope. An explicit `--parent-branch` that does not verify SHALL end the run, writing nothing, with `Cannot start /sai-deep-review: --parent-branch {branch} does not verify as a commit.`; a diff scope whose default candidates (the `origin/HEAD` default, `master`, `main`) all fail to verify SHALL end it with `Cannot start /sai-deep-review: no parent branch verifies (tried {candidates}).` The resolved branch SHALL never be listed as an unused option.

#### Scenario: A mistyped parent branch is refused

- **WHEN** `/sai-deep-review {name} --parent-branch mian` runs and `mian` is not a commit
- **THEN** the run ends before any question with the refusal naming `mian`, and no segment reviews against the default branch

#### Scenario: A staged unrelated change does not stop the final commit

- **WHEN** the user has an unrelated path staged when the run reaches its final commit
- **THEN** the final commit squashes the run without that path, and the path stays staged

### Requirement: A change that cannot start implement is reviewed but not fixed

Before Assessment, `/sai-deep-review` SHALL run the shared read-only `file-manifest.js startable <change-name> --json --cwd <project-root>` check on the resolved change. On refusal it SHALL skip Assessment, fixing and the expert stage, commit the review and audit reports with no code change, and the root `SAI_LEARNINGS.md` when it has a pending change, and print the tool's saved `message` after the summary.

#### Scenario: Change without tasks.md

- **WHEN** `/sai-deep-review {name}` runs on a change that has no `tasks.md` and a report holds a fixable finding
- **THEN** the review and audits complete, no Assessment pass runs, the final commit holds the reports, the close prints the tool's message naming the missing item, and no fix segment starts

#### Scenario: Plan in the earlier format

- **WHEN** `/sai-deep-review {name}` runs on a change whose `tasks.md` still has `## Required Documentation`
- **THEN** the startable check refuses, the reports are finalized alone, and Close prints the earlier-format message with `/sai-plan {name}` guidance

### Requirement: /sai-deep-review runs unattended in the shape of /sai-build

`sai/commands/deep-review/coordinator.md` SHALL be the single card of `/sai-deep-review` and SHALL chain, in one session and in this order, the review segment, the triage, the activated audit cycles, the Assessment pass, the `/sai-3-implement` fix segment, the expert stage, and the decision records with the final verification and the final commit; a segment SHALL start only when the previous one completed. At its start the coordinator SHALL load only `public-chat`, `remember`, `safe-operations`, `tool-resolution`, `finding-state`, `cache-warming`, `stage-machine-steps`, `subagent-coordinator`, `chat-language`, and the review segment card, loading `expert` only when the expert Start question is pending or an expert pass runs, and SHALL load none of `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, `no-commit-guard`, `bounded-dispatch-retry`, or `composition`. Without `--unattended`, between its start and its close the run SHALL ask the user only the Start round (the audit selection and, when no other source answers, the expert agent Start question), the accessibility dev-server URL, an audit worker question that nothing answers and whose answer would change the report, the escalation of an obstacle in the review or fix segment, and the reconciliation questions of `ask`. With `--unattended` it SHALL ask none of them. The run SHALL have no human findings selection mode.

#### Scenario: A run with findings asks no selection question

- **WHEN** `/sai-deep-review {name}` runs and the review and an audit report hold fixable findings
- **THEN** the run asks no findings selection question and goes from the audits to the Assessment pass, the fix segment, and the expert stage

#### Scenario: The coordinator loads no shared orchestration

- **WHEN** `sai/commands/deep-review/coordinator.md` is read
- **THEN** it fetches none of the shared orchestration files and none of `composition.md`, `findings-selection.md`, or a `command-bootstrap.md`

### Requirement: The accessibility URL is asked before the audit batch

When accessibility is activated, the run has `--runtime`, the run has no `--url`, and the run has no `--unattended`, `/sai-deep-review` SHALL ask the user for the dev-server URL once, before any audit worker exists, in one question that also lets the user decline. A URL answer SHALL join the accessibility options; a decline, and an unattended run, SHALL hand the accessibility worker `--runtime` without a URL, and the runtime part of its report SHALL be marked unavailable.

#### Scenario: Runtime accessibility without a URL

- **WHEN** `/sai-deep-review {name} --runtime` activates accessibility without `--url` or `--unattended`
- **THEN** the URL question is asked before the audit workers are created and no runtime question pauses the parallel audits afterwards

### Requirement: An unanswerable audit question pauses only its own audit

The coordinator SHALL answer an audit worker `needs_input` report's `question` itself when the change, its artifacts, or the repository answer it, and keep the answer as an assumption for the close. When nothing answers it and the answer would change the report, it SHALL put the question to the user through the native picker with options that each name a different way forward, and only that audit's cycle SHALL wait while the other cycles keep running; with `--unattended` it SHALL instead answer with its best reading and keep it as an assumption. Several pending questions SHALL be asked one at a time in the fixed order security, performance, accessibility. A question whose answer would not change the report SHALL be answered with the coordinator's best reading and kept as an assumption.

#### Scenario: A report-changing question escalates

- **WHEN** the security worker returns a `needs_input` report whose question nothing in the change or repository answers and whose answer would change its report, while performance is also running, in a run without `--unattended`
- **THEN** the question reaches the user through the native picker and only the security cycle waits for the answer

### Requirement: A failed audit does not close the run

An audit whose worker returns an accepted `failed` report, or whose obstacle budget of 3 attempts is exhausted (a report that does not validate included), SHALL NOT close the run and SHALL NOT escalate: the coordinator SHALL record it as `failed` with its summary or last obstacle, commit nothing for it, leave any earlier report of that audit as it was, and let the other audits finish. A failed audit's findings SHALL never enter the Assessment pass or the fix segment.

#### Scenario: One audit fails

- **WHEN** the performance audit fails while security and accessibility complete
- **THEN** the close shows performance as `failed` with its reason, security and accessibility as completed, and the Assessment pass reads no performance findings

### Requirement: An Assessment pass decides which findings the fix segment fixes

When the review segment completed, the startable check answered `ok: true`, and at least one report of the run holds a fixable finding, an Assessment pass SHALL decide, for each fixable finding that carries no ` (EXCLUDED: …)` or ` (FIXED)` mark, whether the fix segment fixes it or it is excluded. Under `no`, the coordinator SHALL run the pass itself over `review.md` and the reports of the audits completed in this run, in the order review, security, performance, accessibility, and SHALL append ` (EXCLUDED: <reason>)` with a concrete one-line reason to the heading of each finding it excludes, changing nothing else. Under `auto` or `ask`, the expert `sai-expert-worker` in assessment mode SHALL make the same decision over the same reports, and the coordinator SHALL undo every change outside those marks and treat it as an obstacle: `finding-marks.js verify --repair` keeps only the marks the expert's findings name on fixable, unmarked findings of the reports preserved by a `plan-git.js snapshot` before the pass, and `plan-git.js scope` names every other changed path. Neither SHALL mark a Question, apply a fixed selection rule, threshold, or severity cutoff, or dispatch `sai-review-fix-worker`. The coordinator SHALL commit each report in which the pass wrote a mark alone, as a temporary commit, and SHALL start the fix segment only when `finding-marks.js list` counts at least one fixable finding left without a mark. Before dispatch it SHALL call `sai-state build-open` once in phase `fix` with caller `deep-review`, the held id and prepared generation, the resolved expert answer, and the scoped report paths of the run; on failure it SHALL print the detail and stop before worker dispatch. It SHALL then follow `sai/commands/implement/coordinator.md` with the opening verdict, the resolved `change_name`, those reports as its Composition reports, and, for a diff scope, the parent branch resolved at Start.

#### Scenario: Some findings are excluded

- **WHEN** the Assessment pass excludes two of five fixable findings
- **THEN** the two carry ` (EXCLUDED: <reason>)` on their heading lines, their reports are committed alone as temporary commits, and the fix segment fixes only the other three

#### Scenario: Every finding is excluded

- **WHEN** the Assessment pass excludes every fixable finding
- **THEN** no fix segment and no expert stage start, the final commit holds the reports with their marks, and the close lists each excluded finding with its reason and the way to apply it by removing its mark and running `/sai-build {name}`

#### Scenario: Only Questions remain

- **WHEN** the reports of the run hold Questions and no fixable finding
- **THEN** no Assessment pass, no expert stage, and no fix segment run, and the close says that Questions stay open for the user

### Requirement: The close reports every segment

After the last segment that ran, the coordinator SHALL print one report: the counts by category that `lint.js review-report` reads from the final `review.md`, with its report path and commit state, the closing reports of the fix segment and the expert stage when they ran, and no `## Recommended Audits` block; then, each only when it has entries, the expert answer with its source and the stages the expert ran with their rounds, the per-audit status lines with their counts, report path, and commit state, the illegible-triage warnings, the unused-options lines, the recorded assumptions, the audits not selected at Start apart from the audits the triage left inactive, the defaults `--unattended` applied, the fixed findings and the excluded findings that `finding-marks.js list` reports, the excluded ones with their reasons and the way to reopen them, the findings the fix segment left open, and the note that Questions stay open, and SHALL end with exactly `Deep review done.`. A review or fix segment that ends blocked, stopped, or with a failed precondition SHALL print its report and end the run without a closing line.

#### Scenario: Completed run closes with the deep-review line

- **WHEN** a run completes its review, audits, Assessment pass, fix segment, and expert stage
- **THEN** the close lists the expert answer, the audits, the fixed and excluded findings, and ends with exactly `Deep review done.`, with no `Review done.`, `{Audit} audit done.`, or `Implement done.` line

### Requirement: Audit cycles of /sai-deep-review validate their reports through the shared transport

`/sai-deep-review` SHALL follow `sai/policies/subagent-coordinator.md` for every audit report. Each activated audit cycle SHALL open its worker's own report directory with `subagent-reports.js open` before the worker exists, and every message to that worker SHALL open with that directory's `--report-dir` line and its expected `--report-file`. The driving session SHALL receive every audit report against its own cycle's report directory and with the `--command` of its own audit before reading any field, and SHALL pass each accepted progress report to `sai-state emit <id> {audit}-steps@1 --progress --report-dir <dir> --report-file <expected file>`, issuing these calls one at a time in the fixed order security, performance, accessibility among the reports that are ready. A cycle that ends with its report verified and committed or left on disk SHALL close its report directory; a cycle recorded as `failed` SHALL keep it. Claude Code and opencode SHALL behave identically.

#### Scenario: Parallel audits each use their own report directory

- **WHEN** security and accessibility are activated and their workers run in parallel
- **THEN** each creation message opens with the `--report-dir` line of its own cycle, and the driving session validates the security report with `--command security` and the accessibility report with `--command accessibility`, one at a time

#### Scenario: A failed cycle keeps its report directory

- **WHEN** the performance cycle is recorded as `failed`
- **THEN** its report directory stays on disk while the completed cycles close theirs

### Requirement: A rerun reuses legible reports and resumes unfinished segments

A rerun of an interrupted `/sai-deep-review`, a run whose inspection classifies `retry` from the squash base an earlier run of the change recorded and did not squash, SHALL reuse the recorded expert answer and squash base; when the recorded base is no longer an ancestor of `HEAD`, inspection SHALL classify `start-over`, name the earlier temporary commits left unsquashed, and regenerate `review.md`; a run after a completed one SHALL be a new run that regenerates `review.md`. When `openspec/changes/{name}/review.md` exists and its three `Surface touched:` values are legible, it SHALL NOT run the review segment again, and it SHALL NOT run an activated audit that already has its report; an activated audit with no report SHALL run. The Assessment pass SHALL judge only fixable findings with no ` (EXCLUDED: …)` or ` (FIXED)` mark. The fix segment SHALL resume through the Resuming rule of the implement segment. When `review.md` is missing or any of its values is illegible, the review SHALL run again from the start.

#### Scenario: Rerun after an interrupted fix segment

- **WHEN** `/sai-deep-review {name}` runs again after a run stopped inside its fix segment, with a legible `review.md` and both audit reports present
- **THEN** the review and the existing audit reports are reused, the Assessment pass judges only the findings with no mark, and the fix segment resumes through the implement segment's own resume

#### Scenario: Illegible triage forces a new review

- **WHEN** `review.md` exists but one of its `Surface touched:` values is illegible
- **THEN** the review segment runs again from the start

### Requirement: Deep review never takes up the build state of `/sai-build`

`/sai-deep-review` and `/sai-build` SHALL keep their build state in the same `implement-run@1` session, and each SHALL record its own name in its `build_owner` field with the squash base, a start-over included, bound to the canonical Git worktree. At Start, before any question and whatever its arguments, `/sai-deep-review` SHALL run one read-only `sai-state implement-inspect` with caller `deep-review`, hold the id and inspection token, print a failed verdict's detail, and stop without writing. The binding SHALL be verified before reusing answers, offering or executing discard, and recovering a run; a foreign, unverifiable, or legacy run without ownership evidence SHALL be preserved and the run SHALL stop, with no automatic retirement or replacement. On `conflict`, `/sai-deep-review` SHALL first ask, without `--unattended`, whether to discard that state; only an explicit `Discard and start` answer SHALL confirm retirement, and the run SHALL follow the safe-operations gate and call `sai-state implement-discard` once with the held id and token. Discard SHALL first restore every recorded `swap` (stopping on failure naming the record with no further writes), retire active or escalated work as stopped, reset build state including `expert_checkpoint`, durably invalidate discarded answers and authorization, clean only verified run-owned directories, preserve user work and earlier temporary commits, report the latter as unsquashed, return a fresh new state, and reuse neither the recorded `expert_answer` nor `publication` answer. A `stop` answer, a cancelled question, `--unattended`, or a question that cannot be asked SHALL end the run, writing nothing, with `Cannot start /sai-deep-review: an interrupted /sai-build of {name} holds its build state; rerun /sai-build {name} to finish it.` A rerun SHALL take up only a squash base whose `build_owner` is `deep-review` and whose worktree binding verifies.

#### Scenario: An interrupted build blocks a deep review of the same change

- **WHEN** `/sai-build {name}` stopped after its first temporary commit and `/sai-deep-review {name} --expert auto --unattended` runs next
- **THEN** the run ends before any question with the refusal naming `/sai-build {name}`, and the build's base, temporary commits, and expert answer stay untouched

#### Scenario: An abandoned build is discarded

- **WHEN** `/sai-build {name}` stopped and the user answers `discard` when `/sai-deep-review {name}` asks
- **THEN** the deep review discards the build's implement run, starts a new run (never a rerun) with `build_owner` `deep-review` that reuses neither the build's recorded answers nor its saved target, and its closing report names the build's temporary commits left unsquashed

#### Scenario: Unverifiable build state is preserved

- **WHEN** the saved run has no verifiable worktree binding
- **THEN** Deep Review stops with the inspection detail, retires and cleans nothing, and asks no discard question

### Requirement: Deep review binds its review run before review commits

Before the review segment can commit, `/sai-deep-review` SHALL call `sai-state build-open` once in phase `prepare` with caller `deep-review`, the held id and inspection token, and the resolved expert answer. On failure it SHALL print the detail and stop before dispatch. The call SHALL bind ownership and the review baseline, record the squash base, build directory, owning command, and expert answer, and leave Implement unopened. It SHALL then record the run's Git baseline with `plan-git.js baseline --build-dir <build directory> --base <base> --adopt-head`, hold the returned generation for the later fix segment, follow Re-entry on `retry`, and regenerate `review.md` on a fresh or start-over run while naming unsquashed temporary commits on start-over.

#### Scenario: Prepare binds the review baseline without opening Implement

- **WHEN** Deep Review starts a fresh review after audit selection
- **THEN** `build-open` in phase `prepare` records `build_owner` `deep-review`, the base, build directory, and expert answer before `review.md` is committed, and leaves Implement unopened

### Requirement: Temporary commits squash into one final commit

`/sai-deep-review` SHALL record the squash base before its review segment commits anything. Every commit of the run before its close SHALL be a temporary commit with the subject `chore(deep-review): temporary commit of <review|security|performance|accessibility|assessment|expert stage>`. Every commit SHALL go through `plan-git.js` on the run's build directory: each temporary commit with `checkpoint`, the final commit with `finalize --base <recorded base>`. A completed run SHALL end with one local final commit that squashes the run from the recorded base and holds the reports, the marks, the inherent-risk ratings block of `review.md`, the decision records, the product paths, and the root `SAI_LEARNINGS.md` with its pending change even when the dirty baseline protects it, also when no fix segment ran and the commit otherwise holds only the reports. A change the user had staged that the run did not make SHALL NOT stop the final commit: it stays staged and out of it. A rerun SHALL take the recorded base. A report that git ignores SHALL stay on disk uncommitted and out of the final commit. While the audit workers run in parallel, the coordinator SHALL issue every `sai-state` call and every commit one at a time, in the fixed order security, performance, accessibility. Nothing SHALL be pushed, and only the fix segment and the expert stage SHALL change code.

#### Scenario: One final commit after a full run

- **WHEN** a run completes two audits, marks one report in the Assessment pass, completes two fix steps, and completes an expert stage
- **THEN** the temporary commits are squashed into one local final commit whose parent is the recorded base

#### Scenario: Parallel audits commit one at a time

- **WHEN** the security and accessibility reports are verified while both workers ran in parallel
- **THEN** the coordinator commits the security report alone and then the accessibility report alone

#### Scenario: A report the project ignores stays out of the final commit

- **WHEN** a report matches `git check-ignore`
- **THEN** it stays on disk uncommitted and is not part of the final commit

#### Scenario: Learnings join a commit of reports alone

- **WHEN** no fix segment ran and the root `SAI_LEARNINGS.md` has a pending change
- **THEN** the final commit holds the reports and that change

### Requirement: The fix segment shares Implement's Git and proof, the rest of the run shares Build's

The fix segment SHALL commit its steps, attribute its workers' changes, and prove its workers' test runs through the shared Implement mechanisms (`plan-git.js --build-dir` on the run's build directory, whose baseline Deep Review recorded at Start, and `plan-proof.js`), with its handed-over reports entering the first step's commit. Deep Review's report, assessment, decision-record, and expert-stage commits SHALL be `plan-git.js checkpoint` temporary commits, its expert stage SHALL take the product, attribution, and empty-product rule of `sai/commands/build/expert-checkpoint.md`, and its final commit SHALL be `plan-git.js finalize`, with no review base.

#### Scenario: A fix step commits through the shared tool

- **WHEN** the fix segment closes a step while the user has an unrelated file staged
- **THEN** the step commit leaves that file staged, and Deep Review's final commit still squashes every temporary commit from the recorded base and leaves that file staged

### Requirement: The expert stage reviews the build of the fixes

Under `auto` or `ask`, after the fix segment, `/sai-deep-review` SHALL run the expert stage of `sai/commands/build/expert-checkpoint.md` § Expert stage against the build worker that the fix segment kept alive, with at most three feedback rounds, and SHALL NOT run the review stage of `/sai-build`. When the stage closes, it SHALL record `expert_checkpoint` as `done`. Under `no`, it SHALL record `skipped`. Each expert pass SHALL be bounded by a `plan-git.js snapshot` that preserves the product's pre-stage content and a `scope` call with the expert's claims, as `/sai-build` does: `out_of_scope` paths go back to the expert, and `unknown` paths are named in the closing report and left uncommitted, except the root `SAI_LEARNINGS.md`, whose change the final commit carries; a failed pass SHALL restore only the expert's attributed product edits through `plan-git.js restore`, leaving the index and pre-stage work unchanged. An empty product SHALL run no stage and record `expert_checkpoint` as `skipped`. An expert obstacle, an uncertain restore, or a change the expert's findings do not explain, SHALL stop the run with no final commit and keep its temporary commits for a resume. The run SHALL never fall back silently to the coordinator Assessment.

#### Scenario: Expert stage closes within three rounds

- **WHEN** the expert accepts the build after its second feedback round
- **THEN** the stage makes one temporary commit with the subject `chore(deep-review): temporary commit of expert stage`, records `expert_checkpoint` as `done`, and the run continues to the final commit

#### Scenario: Expert unavailable stops the run

- **WHEN** the expert fails with its obstacle budget exhausted, or its report is missing, failed, or still invalid after its single return to the same expert
- **THEN** the run stops with no final commit, keeps its temporary commits, and runs no coordinator Assessment in its place

### Requirement: Ask mode asks at most twice in deep review

Under `ask`, `/sai-deep-review` SHALL ask the user at most twice. The first question comes after the Assessment pass and offers to keep the expert's exclusions, lift them, or name identifiers to lift or to exclude. The second comes after the expert stage, and only when a disagreement with the build worker is still open after the stage's last round, and offers to keep or undo the expert's changes. A dismissed question SHALL keep the expert's verdicts. No second question SHALL be asked when no disagreement is open.

#### Scenario: Dismissed Assessment question keeps verdicts

- **WHEN** the user dismisses the question after the Assessment pass
- **THEN** the expert's exclusions stand and the fix segment fixes the open findings

#### Scenario: No open disagreement asks nothing

- **WHEN** the expert stage closes with no disagreement open
- **THEN** no second question is asked and the expert's decision stands

### Requirement: The expert answer is resolved once at Start

`/sai-deep-review` SHALL resolve the expert answer once at Start, after the shared read-only inspection and ownership clearance and before the review segment commits anything. `sai-state implement-inspect --caller deep-review`, given the `--expert` value `invocation.js deep-review` parsed, SHALL resolve the sources in order: the `--expert` argument, the recorded `expert_answer` value from verified Deep Review state on a retry, and the `expert.deepReview` setting, returning the expert question when none answers; the last source is the expert agent question of the Start round; with `--unattended` the last source is `auto` instead of the question. The answer SHALL be recorded in the `implement-run@1` state of key `implement-{name}` through `build-open` phase `prepare` after the audit selection, and a rerun SHALL reuse the recorded answer without asking again.

#### Scenario: Argument wins over the setting

- **WHEN** `/sai-deep-review {name} --expert no` runs and `expert.deepReview` is `auto`
- **THEN** the run uses `no`, and the setting is not asked for an answer

#### Scenario: Undeliverable Start question with a pending expert agent answer

- **WHEN** the run has no `--unattended`, the harness question tool cannot present the Start round, and the expert agent answer is still pending
- **THEN** the command ends before anything is written, with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them. To choose the expert agent mode, pass --expert no or auto, or set expert.deepReview.`

#### Scenario: Undeliverable Start question with only the audit question pending

- **WHEN** the run has no `--unattended`, the harness question tool cannot present the Start round, and only the audit question is pending
- **THEN** the command ends before anything is written, with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them.`

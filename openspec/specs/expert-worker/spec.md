# expert-worker Specification

## Purpose

Provide an independent expert agent pass over a product at the one checkpoint where it is complete and about to settle, with a worker that finds defects against the approved scope and corrects the ones it may correct, and a coordinator that keeps or reverts each correction.

## Requirements

### Requirement: Pinned expert agent worker

The system SHALL provide the routed worker `sai-expert-worker`, with its contract at `sai/commands/expert/worker.md`, pinned in the worker matrix under the phase `expert` with the binding stem `expert`, and materialized for Claude Code and opencode.

#### Scenario: Managed roster materialization

- **WHEN** the installer expands the worker matrix for either harness
- **THEN** it SHALL produce sixteen worker bindings and sixteen managed agent files, including the expert agent binding and agent.

### Requirement: Expert capability profile without delegation

The `worker-expert` capability profile SHALL grant the expert agent read, edit, write, and shell access for read-only verification and `subagent-reports.js`, and SHALL grant no subagent dispatch.

#### Scenario: Expert write scope

- **WHEN** the expert agent corrects a product
- **THEN** it SHALL write only its allowed write paths, the corrected-document copies in its report directory, and its own report, and it SHALL dispatch no subagent.

### Requirement: Closed expert report shape

A `completed` report of the expert agent SHALL carry the closed `findings` list, which MAY be empty, and, in document mode only, `corrected_documents`; each finding SHALL carry `identifier`, `severity`, `location`, `issue`, and `correction`, an optional `paths` list, and a severity of exactly `High`, `Medium`, or `Low`.

#### Scenario: Invalid severity

- **WHEN** a report carries a finding whose severity is outside `High`, `Medium`, and `Low`
- **THEN** `worker-report-validator.js validate --command expert` SHALL reject the report with an error naming the finding and the closed severity set.

### Requirement: Document-mode expert pass

The explore checkpoint SHALL take over every change document of the crystallized set in document mode: the coordinator SHALL export each document with its hash, and the worker SHALL verify each file against its hash before taking it over and SHALL return a corrected copy only when `change-document.js check-set`, run on the copy with `--slice` and `--cwd <project root>`, answers `ok: true` with the document dispatchable and an empty `references.missing`.

#### Scenario: Corrected copy fails the document check

- **WHEN** a corrected copy fails `change-document.js check-set`
- **THEN** the correction SHALL be discarded without amending the stored document, and the finding SHALL count as discarded in the closing report.

### Requirement: All-or-nothing verification of kept corrections

The run SHALL establish, from the producer's delivered proof or an independent rerun where that proof cannot establish it, whether the checks and tests the command names pass over the kept corrections. When one fails, the checkpoint SHALL revert every worker change so that the product equals its state before the checkpoint; where the command reverts by editing, the worker undoes its own changes and the result is verified again before any commit.

#### Scenario: Kept correction fails a test

- **WHEN** a kept correction fails a check or a test
- **THEN** the run reverts every worker change and states in one line which check or test failed

### Requirement: Checkpoint positions in the three commands

`/sai-explore` SHALL run the checkpoint after it registers the crystallized documents and before round 1 of its pre-route actions, and SHALL print the stored documents when the checkpoint completes; `/sai-plan` SHALL run its expert pass in the plan stage after both segments completed, after its conditional temporary checkpoint and before the final local commit, with the contrast, the reconciliation, and the final verification of `plan-whole-plan-expert`; and `/sai-build` SHALL run its expert stage after segment 1 completed under the answers `auto` or `ask`, and its review stage after the expert stage or, under the answer `no`, after segment 1, both before the final verification and the final commit, and before the decision records, the change telemetry, and the publication.

#### Scenario: Build checkpoint placement

- **WHEN** a `/sai-build` run holds an `auto` or an `ask` expert agent answer
- **THEN** the expert stage SHALL run after segment 1 completed, the review stage SHALL run after the expert stage, and both SHALL run before the final verification.

### Requirement: Production-only corrections in the build checkpoint

In the build expert and review stages the coordinator SHALL pass the files the build changed against its run base, excluding the dirty-baseline paths recorded before segment 1, everything under `openspec/`, `SAI_LEARNINGS.md`, and the test paths that `tasks.md` records, as the product and the allowed write paths. After every expert pass, every review-worker report, and every correction round, the coordinator SHALL read the changed paths since the previous temporary commit, untracked files included, and SHALL send every path outside the product to the code owner, which SHALL undo the change by editing the file; the closing report SHALL report it.

#### Scenario: Correction touches a test file

- **WHEN** the expert, the implementer, or the review worker changes a test path that `tasks.md` records during the build stages
- **THEN** the coordinator's out-of-product check SHALL find it, the code owner SHALL undo the change by editing the file, the closing report SHALL report it, and no such test file SHALL change.

### Requirement: Agent-facing text corrections

When the product is, or contains, text an agent will read, the expert agent SHALL load the `writing-for-agents` skill through the harness skill mechanism and judge that text against it, and when the skill is unavailable it SHALL say so in one line of its `summary` and continue.

#### Scenario: Skill unavailable

- **WHEN** the expert agent cannot load the `writing-for-agents` skill
- **THEN** it SHALL name that absence in one line of its `summary` and continue the pass.

### Requirement: Closing report of the checkpoint

Outside `/sai-build`, the run SHALL report the checkpoint with one line per kept or discarded correction with its reason, one line per finding reported without a correction, the scope observations when any were reported, and one line when the worker report was missing, failed, or still invalid after its single return, after which the run SHALL continue as after a `no` answer. The first invalid expert report SHALL go back once to the same expert with the validator's errors, asking only for the report of the work already done, and SHALL spend one attempt where the caller has an obstacle budget; a second consecutive invalid report, or a missing or failed report, SHALL take the caller's own outcome, which by default is this closing line; a pass with no findings SHALL be reported as `Expert agent: no findings.` with no findings list, no contrast, no reconciliation question, no summary line, and no commit.

#### Scenario: Expert report missing or failed

- **WHEN** the expert agent's report is missing, failed, or invalid a second consecutive time
- **THEN** the run SHALL print one line naming that outcome and continue as after a `no` answer.

#### Scenario: A first invalid expert report goes back once

- **WHEN** the expert agent's first report does not validate
- **THEN** the coordinator returns the validator's errors to the same expert once, asking only for the report of the work already done, and repeats no work

### Requirement: Findings stay out of the repository

The checkpoint SHALL write no repository report file, and a command's own review artifact SHALL stay as its review segment wrote it. `/sai-build` writes no review artifact, so its stages change none.

#### Scenario: Build checkpoint corrections

- **WHEN** the build stages keep corrections
- **THEN** no file under `openspec/changes/{name}/` SHALL change, and the closing report SHALL name the temporary commits that hold the corrections.

### Requirement: Direct Build checkpoint position and product

The Direct Build expert stage SHALL run at `step-6c`, after the Step 6 backfill execution and before the Step 6d final verification and the Step 7 archive preparation, and it SHALL honor every resolved answer: `no` skips it, `auto` runs it and the expert decides alone, and `ask` runs it and asks the user one question when the feedback loop closes before keeping the expert's final corrections. Its owner SHALL be the expert agent, which takes over the whole product from `base_sha` and corrects it. Its mode SHALL be mutations, and its product and allowed write paths SHALL be the production and test files of the run's first-seen changed-path union, the new test files the expert creates in the project's test locations, and the change artifacts already on disk under `openspec/changes/{name}/`: `proposal.md`, `specs/**/*.md`, and `.openspec.yaml`. Every other existing test file, main specs, and the archive SHALL stay outside the product, and a kept new test file SHALL join the first-seen changed-path union; on the `no-specs` route the product SHALL be the code and its tests, because the drafts stay in the transfer directory. A write outside the product SHALL be reverted and reported.

#### Scenario: Placement between suite gate and backfill

- **WHEN** the Step 6 backfill execution returns a clean result and the resolved expert agent answer is `auto` or `ask`
- **THEN** the expert stage runs at `step-6c`, after the backfill execution and before the Step 6d final verification.

#### Scenario: Test file of the run is part of the product

- **WHEN** the expert corrects a test file the implementer created or modified in this run
- **THEN** the correction stays in the product only when a finding of the report lists that test path and justifies the change against the Direct Build document, and it goes to the build worker for its accept or reject like any other change.

#### Scenario: Unjustified test change rejected

- **WHEN** the expert changes a test file of the run and no finding of its report lists that path with a justification
- **THEN** the coordinator rejects the change without spending a feedback round, the expert undoes it by editing the file, and the closing report names it.

#### Scenario: Weakening test change judged by the build worker

- **WHEN** a justified test change weakens or removes an assertion the document requires
- **THEN** the build worker rejects it in the relay, in Step 6c or Step 6d, and the change follows the feedback rounds of its loop.

#### Scenario: New regression test joins the run

- **WHEN** the expert creates a new test file in the project's test locations and a finding justifies it
- **THEN** the coordinator keeps it, the path joins the first-seen changed-path union, and the temporary commit and the archive plan carry it.

#### Scenario: Existing test file outside the run excluded from the product

- **WHEN** the expert changes an existing test file outside the run's first-seen changed-path union
- **THEN** the coordinator sends the change back, the expert undoes it by editing the file, and the closing report names it.

#### Scenario: Change artifacts are part of the product

- **WHEN** the expert corrects `proposal.md`, a spec delta, or `.openspec.yaml` under `openspec/changes/{name}/`
- **THEN** the correction stays in the product and is kept or reverted with its finding as one block.

### Requirement: Direct Build checkpoint verification and commit rule

After the expert's feedback rounds close, the Direct Build route SHALL run the final verification of Step 6d on the complete state: the tests `test-select.js` selects for the changed paths under `sai/policies/test-execution.md`, with only a new failure against the Step 2b classification counting, then one full suite on the final tree, skipped when the tree hash of `HEAD` equals the recorded `full_suite_tree` and no path changed beyond the dirty git state, and otherwise recorded as `full_suite_tree` after a green run, and, when an artifact changed, `openspec validate <change-name>` and `check-delta-headers.js`. A failing check SHALL go to the expert as an ordered finding list, and the build worker SHALL take no part. A correction that needs a new test SHALL be reported without a correction. The expert stage and the final verification SHALL create no commit grant; the coordinator SHALL make each temporary commit, and the archive step SHALL squash them into the final commit. The findings SHALL live only in the worker report and the closing report; the repository SHALL gain no findings artifact.

#### Scenario: Kept correction fails a new test

- **WHEN** the final verification produces a test failure that the Step 2b classification did not record as flaky or pre-existing
- **THEN** the expert corrects it within its three rounds, and when the failure remains after the third round the route stops before archive and the closing report names the temporary commits.

#### Scenario: A failing artifact check reverts the expert stage

- **WHEN** `openspec validate`, `check-delta-headers.js`, or the final verification still fails after the third expert round
- **THEN** archive does not run, no final commit is made, the temporary commits stay on the branch unsquashed, and the closing report names the failed check.

### Requirement: Direct Build checkpoint answer recording

The Direct Build run SHALL record the resolved answer as `expert_answer` and the handled checkpoint as `expert_checkpoint` (`done`, or `skipped` when it ran nothing) in `direct-build-run@1` on the explore route, and in the conversation for `/sai-direct-build`. A resumed run SHALL reuse the recorded answer and SHALL NOT run the checkpoint twice.

#### Scenario: Resumed run reuses the recorded checkpoint

- **WHEN** a resumed Direct Build run finds `expert_checkpoint` recorded as `done`
- **THEN** it does not run the checkpoint again, and the kept corrections already on disk travel in the archive commit.

### Requirement: Auto-mode findings summary

In `auto` mode, once every finding is decided and before a discarded correction is reverted or a stored document is amended, the coordinator SHALL print one summary line with two counts per severity: the findings the expert agent reported and the findings whose corrections the decision keeps, for example `Expert agent: reported High=1 Medium=2 Low=0; accepted High=1 Medium=0 Low=0`. A kept correction that verification later reverts, and a corrected copy that is later discarded, SHALL be named in the closing report. A pass with no findings SHALL print no summary line.

#### Scenario: Auto decision reports its counts

- **WHEN** an `auto` checkpoint decides every finding
- **THEN** it SHALL print one summary line with the reported and accepted counts per severity before a discarded correction is reverted or a stored document is amended.

### Requirement: Direct Build expert feedback rounds are bounded per loop

Each Direct Build expert feedback loop SHALL run at most three rounds, counted separately from every other loop. The coordinator SHALL relay the expert's changes to the build worker as one list, and the build worker SHALL answer accept or reject for each change with a reason and SHALL add no change. After the third round the expert's version SHALL stand, and a disagreement that remains SHALL be recorded in the closing report.

#### Scenario: Third round ends without agreement

- **WHEN** the third feedback round ends with a rejected change
- **THEN** the expert's version stands and the disagreement is recorded in the closing report.

### Requirement: Direct Build expert stage checks the run's paths

The coordinator SHALL read the diff from the previous temporary commit to the working tree and SHALL send back every changed path outside the run's paths. The expert SHALL undo such a change by editing the file, never by a restore command, and the closing report SHALL name each reverted path.

#### Scenario: Path outside the run is undone by editing

- **WHEN** the diff check finds a changed path outside the run's paths
- **THEN** the expert undoes the change by editing the file and the closing report names the path.

### Requirement: Direct Build terminal report lists expert Pre-existing findings

The Direct Build terminal report's execution details SHALL carry a `Pre-existing findings` record listing every `Pre-existing` finding of the expert agent, one line each with its location and issue, and SHALL omit that record when there is none.

#### Scenario: The expert agent held Pre-existing findings

- **WHEN** the expert agent marked at least one finding `Pre-existing`
- **THEN** the terminal report's execution details list each one under `Pre-existing findings`.

### Requirement: Closing report of the build stages

For `/sai-build`, the run SHALL report each stage that ran with its rounds, each accepted and rejected change with its reason, each retired and countered justification, the code owner of the review stage, the temporary commit it made or that it made none, every change outside the product that its owner undid, and every finding of the review worker. With the expert agent answer `no`, the run SHALL report the review stage alone, with the implementer as code owner.

#### Scenario: Build reports each stage

- **WHEN** a `/sai-build` run closes after its expert and review stages ran
- **THEN** the closing report lists, for each stage, its rounds, its accepted and rejected changes with their reasons, its retired and countered justifications, and its temporary commit or that it made none

#### Scenario: Build with answer no reports no stage

- **WHEN** a `/sai-build` run closes with the expert agent answer `no`
- **THEN** the closing report names the review stage and the implementer as its code owner, and says that no expert stage ran

### Requirement: Deep-review assessment mode

The expert worker SHALL accept `Mode: assessment` for `/sai-deep-review`. Its product SHALL be the run's review reports, its allowed write paths SHALL be those report files, and its only edit SHALL be appending ` (EXCLUDED: <reason>)` to the heading of each fixable finding it excludes. It SHALL NOT mark a Question or a finding that already carries a mark, SHALL change nothing else in a report, and SHALL edit no code. Its report SHALL carry one finding per exclusion, with the source-qualified identifier, the finding's severity mapped to the report's closed `High`, `Medium`, `Low` set (a `Critical` finding reports as `High`), the report location and heading, the finding's title, the reason, and the marked report path in `paths`.

#### Scenario: Assessment excludes one finding

- **WHEN** the expert judges two open fixable findings and excludes one of them
- **THEN** the report that holds it carries the mark on that heading, the worker's report lists one finding with its reason, and no other line of any report changes

#### Scenario: Assessment touches anything else

- **WHEN** the expert's edit would change a body, a severity, a `Summary:` tally, or a file outside the reports
- **THEN** the coordinator undoes that change and treats it as an obstacle

### Requirement: Deep-review expert stage and answer

`/sai-deep-review` SHALL use the same expert agent answer, `no`, `auto`, or `ask`, and the same expert worker as `/sai-build` for its Assessment and its expert stage after the fix build. Its project setting SHALL be `expert.deepReview`. The expert stage SHALL reuse the build worker kept alive by the fix segment and dispose of it when the stage closes.

#### Scenario: Deep review uses the build expert procedures

- **WHEN** `/sai-deep-review` runs with `auto`
- **THEN** the expert stage runs the checkpoint's expert procedures against the fix build with the same round limit and decision rules as `/sai-build`

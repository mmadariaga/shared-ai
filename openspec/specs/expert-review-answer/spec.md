# expert-review-answer Specification

## Purpose

Define the adversarial expert review answer of `/sai-plan` and `/sai-build`, the run-state fields that record it, and the reconciliation modes and questions the three offering commands share.

## Requirements

### Requirement: Answer sources and precedence

`/sai-plan`, `/sai-build`, `/sai-direct-build`, and the Direct Build route of `/sai-explore` SHALL hold one expert review answer of `no`, `auto`, or `ask`, resolved once at Start after the input checks and before the first worker exists, from the first source that yields a value, skipping every source the entry does not have: the `--expert-review [no|auto|ask]` argument, where a bare flag is `auto` and only `/sai-direct-build` holds it; the `expert_review` field recorded in `plan-run@1`, `implement-run@1`, or `direct-build-run@1`; the project setting (`expertReview.plan` for `/sai-plan`, `expertReview.build` for `/sai-build`, `/sai-direct-build`, and the explore Direct Build route), read with its warnings printed verbatim and with one line naming the setting id and its value when it answers; then one native Start question. Both Direct Build entries SHALL resolve the answer after the change document verifies and before the implementer worker is created: the explore route after the run's `start` record, and `/sai-direct-build` after its document hash and `Change name:` checks and before any write or dispatch. An absent, invalid, or unreadable setting SHALL reach the Start question and SHALL never resolve to `no`. The explore route SHALL emit the answer to `direct-build-run@1` as `expert_review` in the same Start step, whatever source answered; `/sai-direct-build` SHALL keep it in the conversation. Step 6c SHALL read only the recorded or held answer and SHALL never read the setting again, so a setting changed mid-run does not change the run. An `ask` answer runs the checkpoint and asks only its reconciliation question. The document checkpoint of `/sai-explore` SHALL read `expertReview.explore` before its per-set question and SHALL record no answer.

#### Scenario: Recorded answer after resumption

- **WHEN** a run resumes and its run state records `expert_review: auto`
- **THEN** the run SHALL use `auto` and SHALL ask no expert review question.

### Requirement: Closed flag value

An `--expert-review` value other than `no`, `auto`, or `ask`, or a second `--expert-review`, SHALL end the run before anything is written with `Cannot start {command}: --expert-review takes no, auto or ask.`

#### Scenario: Invalid flag value

- **WHEN** the invocation carries `--expert-review always`
- **THEN** the run SHALL end before anything is written and print `Cannot start {command}: --expert-review takes no, auto or ask.`

### Requirement: Recorded fields in the run state

`plan-run@1`, `implement-run@1`, and `direct-build-run@1` SHALL provide the closed-choice fields `expert_review`, with the values `no`, `auto`, and `ask`, and `expert_review_checkpoint`, with the values `done` and `skipped`; the shared run core SHALL accept a `choices` declaration that creates one state field, one event, and one `run` view field per declared field.

#### Scenario: Checkpoint runs once

- **WHEN** a resumed run finds `expert_review_checkpoint` recorded as `done`
- **THEN** it SHALL NOT run the checkpoint again.

### Requirement: Start question

The Start question SHALL be presented through the harness's native picker with the options `No`, `Yes, decide the corrections`, and `Yes, ask me before keeping them`, in that order, with the stable values `no`, `auto`, and `ask`, and a cancelled or dismissed question SHALL count as `no`. It SHALL be asked for `/sai-plan`, `/sai-build`, and both Direct Build entries only when no earlier source yields a value, once per run and without a retry. `/sai-direct-build` SHALL check the live tool catalog for the harness question tool — `AskUserQuestion` on Claude Code, `question` on opencode — before it asks, and without that tool it SHALL end before any write with `Cannot start /sai-direct-build: no expert review answer; pass --expert-review no, auto or ask, or set expertReview.build.`; on the explore route a question the picker cannot present SHALL be force majeure under the card's Obstacles, never a hidden `no`.

#### Scenario: Start question cancelled

- **WHEN** the user cancels the Start question
- **THEN** the answer SHALL be `no` and the run SHALL create no worker, no report directory, and no write.

#### Scenario: Unpresentable Start question on the standalone command

- **WHEN** `/sai-direct-build` reaches the Start question and the live tool catalog holds no harness question tool
- **THEN** it prints `Cannot start /sai-direct-build: no expert review answer; pass --expert-review no, auto or ask, or set expertReview.build.`, writes nothing, and dispatches nothing.

### Requirement: Reconciliation modes

In `auto` mode the coordinator SHALL decide the fate of each finding itself; in `ask` mode, and at an explore checkpoint whose answer is `ask` or a yes answer to its question, it SHALL ask the reconciliation question once before keeping any correction; an explore checkpoint answered `auto` SHALL decide each finding without asking.

#### Scenario: Auto mode decides without asking

- **WHEN** the recorded answer is `auto`
- **THEN** the coordinator SHALL keep or revert each correction by itself, state each decision with its reason, and ask no reconciliation question.

### Requirement: Reconciliation question options

The reconciliation question SHALL offer `Keep the recommended corrections`, `Keep all corrections`, and `Discard all corrections`, in that order, with the stable values `recommended`, `keep-all`, and `discard-all`, and SHALL offer only the options that differ in result. Only the findings that carry a correction count toward the option set. When every correction is recommended, the question SHALL offer only `keep-all`, marked as the recommendation, and `discard-all`. When no correction is recommended, the question SHALL offer only `keep-all` and `discard-all`, with `discard-all` marked as the recommendation. In every other case it SHALL offer all three options, with `recommended` marked as the recommendation. A free-text answer SHALL request exactly the corrections its identifiers name, in every case.

#### Scenario: Findings sharing a path

- **WHEN** two findings' corrections change the same path
- **THEN** they SHALL be kept or reverted together, and the closing report SHALL name them together.

#### Scenario: Every correction recommended

- **WHEN** every correction of the review is recommended
- **THEN** the question SHALL offer only `Keep all corrections`, marked as the recommendation, and `Discard all corrections`.

#### Scenario: No correction recommended

- **WHEN** no correction is recommended
- **THEN** the question SHALL offer only `Keep all corrections` and `Discard all corrections`, with `Discard all corrections` marked as the recommendation.

#### Scenario: Some corrections recommended

- **WHEN** some but not every correction is recommended
- **THEN** the question SHALL offer `Keep the recommended corrections`, `Keep all corrections`, and `Discard all corrections`, in that order, with `Keep the recommended corrections` marked as the recommendation.

### Requirement: Dismissed reconciliation question

A dismissed reconciliation question SHALL keep no correction: mutations mode SHALL revert every worker change, document mode SHALL leave the stored documents unchanged, and the run SHALL continue as after a `no` answer; when every finding comes without a correction, the question SHALL NOT be asked.

#### Scenario: Dismissed question in ask mode

- **WHEN** the user dismisses the reconciliation question of an `ask` run
- **THEN** every worker change SHALL be reverted, no document SHALL be amended, and the run SHALL continue as after `no`.

### Requirement: Exempt callers

The document checkpoint of `/sai-explore` SHALL keep no recorded answer, SHALL read `expertReview.explore` before its per-set yes/no question, and SHALL ask that question when the key is absent or invalid; the Plan - Unattended route SHALL pass `--expert-review auto` only when `expertReview.plan` is `auto` and `--expert-review no` otherwise, because the documents already passed explore's checkpoint and a segment never asks the question; and `/sai-3-implement` SHALL strip and ignore the argument.

#### Scenario: Plan route disables the plan checkpoint

- **WHEN** the Plan - Unattended route invokes `/sai-plan` while `expertReview.plan` is absent, `ask`, or `no`
- **THEN** its `arguments_value` SHALL carry `--expert-review no`, and the plan run SHALL ask no expert review question and create no expert review worker.

### Requirement: Explore checkpoint question

The explore checkpoint SHALL ask, through the native picker, whether to review the crystallized documents with an independent expert before choosing a route, with the options `Yes` and `No` in that order, only when `expertReview.explore` is absent or invalid; `auto` and `ask` SHALL run the checkpoint without the question, and `no` SHALL skip it; `No` and a cancelled question SHALL create no worker, open no report directory, and write nothing.

#### Scenario: Explore question declined

- **WHEN** the user answers `No` to the explore checkpoint question
- **THEN** no worker SHALL start, no report directory SHALL be opened, and the flow SHALL continue to round 1.

### Requirement: Findings list before the reconciliation question

Wherever the reconciliation question is asked — `ask` mode, an explore checkpoint whose answer is `ask`, and an explore checkpoint whose yes/no question was answered `Yes` — the coordinator SHALL print the `Recommended:` line and then every finding before the picker, in the conversation language, with identifiers, paths, and severities literal. The `Recommended:` line SHALL name the corrections the coordinator recommends keeping as `Recommended: <ids>`, or read `Recommended: none` when it recommends none. The findings list SHALL order findings `High` → `Medium` → `Low` and by ascending identifier, and SHALL render each finding with the five fields and their order of `@sai/policies/artifact-review-contract.md` § Finding shape: `Identifier`, `Severity`, `Artifact location`, `Issue`, and `Recommended correction`. A finding without a correction SHALL appear in the list and stay outside the decision. The list SHALL live only in the chat: the checkpoint SHALL create no findings file, and the closing report SHALL keep the per-finding detail. A review with no findings SHALL open no reconciliation question and no findings list.

#### Scenario: Ask mode shows the findings before the picker

- **WHEN** the recorded answer is `ask` and the review returns findings
- **THEN** the coordinator SHALL print the `Recommended:` line and the ordered findings list before the reconciliation picker.

#### Scenario: A finding without a correction

- **WHEN** a finding carries no correction
- **THEN** it SHALL appear in the findings list and stay outside the decision.

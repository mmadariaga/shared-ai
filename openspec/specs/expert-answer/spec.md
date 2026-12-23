# expert-answer Specification

## Purpose

Define the adversarial expert agent answer of `/sai-plan` and `/sai-build`, the run-state fields that record it, and the reconciliation modes and questions the three offering commands share.

## Requirements

### Requirement: Answer sources and precedence

`/sai-plan`, `/sai-build`, `/sai-direct-build`, and the Direct Build route of `/sai-explore` SHALL hold one expert agent answer of `no`, `auto`, or `ask`, resolved once at Start after the input checks and before the first worker exists, from the first source that yields a value, skipping every source the entry does not have: the `--expert [no|auto|ask]` argument, where a bare flag at the end of the arguments or before another option is `auto` and any other next word is an invalid value; the `expert_answer` field recorded in `plan-run@1`, `implement-run@1`, or `direct-build-run@1`; the project setting (`expert.plan` for `/sai-plan`, `expert.build` for `/sai-build`, `/sai-direct-build`, and the explore Direct Build route, and `expert.deepReview` for `/sai-deep-review`), read with its warnings printed verbatim once per read and with one line naming the setting id and its value when it answers; then one native Start question. Both Direct Build entries SHALL resolve the answer after the change document verifies and before the implementer worker is created: the explore route after the run's `start` record, and `/sai-direct-build` after its document hash and `Change name:` checks and before any write or dispatch. An absent, invalid, or unreadable setting SHALL reach the Start question and SHALL never resolve to `no`. The explore route SHALL emit the answer to `direct-build-run@1` as `expert_answer` in the same Start step, whatever source answered; `/sai-direct-build` SHALL keep it in the conversation. Step 6c SHALL read only the recorded or held answer and SHALL never read the setting again, so a setting changed mid-run does not change the run. An `ask` answer runs the checkpoint and asks only its reconciliation question. The document checkpoint of `/sai-explore` SHALL read `expert.explore` before its per-set mode question and SHALL record no answer.

For `/sai-build`, the argument, a recorded same-run answer, and `expert.build` SHALL be resolved inside the shared read-only Implement inspection after ownership and continuity permit. A conflict SHALL defer resolution, only a valid same-run `retry` SHALL reuse the recorded answer, and a confirmed discard SHALL resolve on the fresh new state. The answer SHALL be recorded through `build-open`, never by a separate emit. `/sai-deep-review` SHALL resolve its answer the same way, with caller `deep-review`, the `--expert` value `invocation.js deep-review` parsed, and the setting `expert.deepReview`.

#### Scenario: Recorded answer after resumption

- **WHEN** a run resumes and its run state records `expert_answer: auto`
- **THEN** the run SHALL use `auto` and SHALL ask no expert agent question.

### Requirement: Plan and Build load the expert answer policy at the decision point

`/sai-plan` and `/sai-build` SHALL follow `sai/policies/expert.md` § The answer at their existing decision point, after their input checks and before their first worker. Plan SHALL use its opened run. Build SHALL resolve the answer in the shared read-only inspection after the ownership check and before loading Implement, and record it through `build-open` before implementation work. Build SHALL pass no expert option to the implement segment and SHALL load that segment only after the answer resolves; Build owns the checkpoint. Deep Review SHALL resolve its answer after ownership clears and before its review segment commits.

#### Scenario: Build discards another run's state

- **WHEN** the user approves discarding the state from an interrupted `/sai-deep-review` at Build's ownership check
- **THEN** the discarded expert answer is not used as a source when Build resolves its answer

#### Scenario: Build records the expert answer at opening

- **WHEN** Build opens or recovers its Implement run after resolving `ask`
- **THEN** the opening records `ask` in `implement-run@1` before implementation work and emits no separate expert answer

### Requirement: Closed flag value

An `--expert` value other than `no`, `auto`, or `ask`, or a second `--expert`, SHALL end the run before anything is written with `Cannot start {command}: --expert takes no, auto or ask.`

#### Scenario: Invalid flag value

- **WHEN** the invocation carries `--expert always`
- **THEN** the run SHALL end before anything is written and print `Cannot start {command}: --expert takes no, auto or ask.`

### Requirement: Recorded fields in the run state

`plan-run@1`, `implement-run@1`, and `direct-build-run@1` SHALL provide the closed-choice fields `expert_answer`, with the values `no`, `auto`, and `ask`, and `expert_checkpoint`, with the values `done` and `skipped`; the shared run core SHALL accept a `choices` declaration that creates one state field, one event, and one `run` view field per declared field.

#### Scenario: Checkpoint runs once

- **WHEN** a resumed run finds `expert_checkpoint` recorded as `done`
- **THEN** it SHALL NOT run the checkpoint again.

### Requirement: Start question

The Start question SHALL be presented through the harness's native picker with the options `No`, `Yes, decide the corrections`, and `Yes, ask me before keeping them`, in that order, with the stable values `no`, `auto`, and `ask`, and a cancelled or dismissed question SHALL count as `no`, except at the `/sai-explore` document checkpoint, which never counts it as `no`. It SHALL be asked for `/sai-plan`, `/sai-build`, `/sai-deep-review`, and both Direct Build entries only when no earlier source yields a value, once per run and without a retry. `/sai-direct-build` SHALL check the live tool catalog for the harness question tool — `AskUserQuestion` on Claude Code, `question` on opencode — before it asks, and without that tool it SHALL end before any write with `Cannot start /sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert.build.`; `/sai-deep-review` SHALL end before its review segment writes anything, when its Start round cannot be presented and the expert agent answer is still pending, with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them. To choose the expert agent mode, pass --expert no or auto, or set expert.deepReview.`; on the explore route a question the picker cannot present SHALL be force majeure under the card's Obstacles, never a hidden `no`. The per-set mode question of the `/sai-explore` checkpoint SHALL reuse the Start options of `sai/policies/expert.md` without copying them into the Explore card.

For `/sai-build`, the Start question SHALL be part of its single answer round after ownership clears: only outstanding publication and expert questions, publication first and expert second, as one native round on Claude Code or opencode when supported and consecutive native calls in order otherwise. When the harness has no native picker but interactive chat is available, Build SHALL present the outstanding questions together in plain text under `sai/policies/remember.md`, preserving the context, options, and order, and wait for the reply. When no question is needed it SHALL proceed without requiring a picker. Cancellation of a presented question SHALL count as `no` for that question; cancellation of the presented round SHALL apply that rule only to the questions it presented; resolved answers SHALL be preserved. Inability to present a required question SHALL not count as a dismissal, and Build SHALL stop before loading Implement when it cannot ask.

#### Scenario: Build asks both outstanding questions in one round

- **WHEN** Build inspection leaves publication and expert both pending on a harness with a native picker
- **THEN** Build presents publication first and expert second in one round and preserves each answer's scope

#### Scenario: Build presents the round as plain text

- **WHEN** no native picker is available but interactive chat is available and both answers are pending
- **THEN** Build prints the publication and expert questions together in order with their options and waits for the reply

#### Scenario: Build cannot ask a required question

- **WHEN** no native picker is available and interactive chat cannot ask either pending answer
- **THEN** Build stops before loading Implement and does not treat the unanswered conflict or question as consent or `no`

#### Scenario: Start question cancelled

- **WHEN** the user cancels the Start question
- **THEN** the answer SHALL be `no` and the run SHALL create no worker, no report directory, and no write.

#### Scenario: Unpresentable Start question on the standalone command

- **WHEN** `/sai-direct-build` reaches the Start question and the live tool catalog holds no harness question tool
- **THEN** it prints `Cannot start /sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert.build.`, writes nothing, and dispatches nothing.

### Requirement: Reconciliation modes

In `auto` mode the coordinator SHALL decide the fate of each finding itself. In `ask` mode it SHALL ask the reconciliation question once before keeping any correction. For `/sai-plan` the question SHALL be placed after the plan stage's final verification and SHALL be asked whenever corrections remain, even when the design review agrees with them, as `plan-whole-plan-expert` states. At the Explore document checkpoint, these rules SHALL apply to both stored and selected modes: `auto` decides every finding without asking; `ask` opens reconciliation only when at least one correction exists.

#### Scenario: Auto mode decides without asking

- **WHEN** the recorded answer is `auto`
- **THEN** the coordinator SHALL keep or revert each correction by itself, state each decision with its reason, and ask no reconciliation question.

### Requirement: Reconciliation question options

The reconciliation question SHALL offer `Keep the recommended corrections`, `Keep all corrections`, and `Discard all corrections`, in that order, with the stable values `recommended`, `keep-all`, and `discard-all`, and SHALL offer only the options that differ in result. Only the findings that carry a correction count toward the option set. When every correction is recommended, the question SHALL offer only `keep-all`, marked as the recommendation, and `discard-all`. When no correction is recommended, the question SHALL offer only `keep-all` and `discard-all`, with `discard-all` marked as the recommendation. In every other case it SHALL offer all three options, with `recommended` marked as the recommendation. A free-text answer SHALL request exactly the corrections its identifiers name, in every case.

#### Scenario: Findings sharing a path

- **WHEN** two findings' corrections change the same path
- **THEN** they SHALL be kept or reverted together, and the closing report SHALL name them together.

#### Scenario: Every correction recommended

- **WHEN** every correction of the expert agent pass is recommended
- **THEN** the question SHALL offer only `Keep all corrections`, marked as the recommendation, and `Discard all corrections`.

#### Scenario: No correction recommended

- **WHEN** no correction is recommended
- **THEN** the question SHALL offer only `Keep all corrections` and `Discard all corrections`, with `Discard all corrections` marked as the recommendation.

#### Scenario: Some corrections recommended

- **WHEN** some but not every correction is recommended
- **THEN** the question SHALL offer `Keep the recommended corrections`, `Keep all corrections`, and `Discard all corrections`, in that order, with `Keep the recommended corrections` marked as the recommendation.

### Requirement: Dismissed reconciliation question

A dismissed reconciliation question SHALL keep no correction, except where a command's own specification overrides it (`/sai-build` reverts only the disputed changes, `/sai-deep-review` keeps the expert's verdicts): mutations mode SHALL revert every worker change, document mode SHALL leave the stored documents unchanged, and the run SHALL continue as after a `no` answer; when every finding comes without a correction, the question SHALL NOT be asked.

#### Scenario: Dismissed question in ask mode

- **WHEN** the user dismisses the reconciliation question of an `ask` run
- **THEN** every worker change SHALL be reverted, no document SHALL be amended, and the run SHALL continue as after `no`.

### Requirement: Exempt callers

The document checkpoint of `/sai-explore` SHALL keep no recorded answer, SHALL read `expert.explore` before its per-set mode question, and SHALL ask that question when the key is absent or invalid; the Plan hand-off SHALL pass no expert answer to any coordinator because it dispatches none; and `/sai-3-implement` SHALL strip and ignore the argument.

#### Scenario: Plan route disables the plan checkpoint

- **WHEN** the route answer is `Plan`
- **THEN** the hand-off passes no `--expert` value to a plan coordinator, because no coordinator is created and `/sai-plan` asks its own settings-based question

### Requirement: Explore checkpoint question

After the document emit of the crystallized set and before round 1, Explore SHALL read `expert.explore`, print its warnings verbatim, and print the setting id and value when it answers. A valid stored `no`, `auto`, or `ask` SHALL apply without a mode question. If the setting is absent or invalid, Explore SHALL ask the mode question once for the set through the native picker in the conversation language. The question SHALL name the crystallized documents and the expert agent's pass over them against the agreed Goal, Scope, Capabilities, and Edge cases without promising that the user decides the corrections. Its options SHALL be the Start question's options, in the same order and with the same stable values. Explore SHALL hold the resolved mode only in the conversation for this invocation, without recording it, and SHALL read the setting again on a later invocation.

A `no` answer SHALL skip the expert agent pass and proceed to round 1 without a worker, report directory, or expert-related write. A cancelled or dismissed question SHALL NOT count as `no`: Explore SHALL repeat the question, and a failed expert report SHALL offer retry or explicit decline, while round 1 waits. `auto` and `ask` SHALL run the checkpoint using the resolved mode. In `auto`, Explore SHALL print the summary counts only when the expert agent pass returns findings. A pass without findings SHALL print one line and open no reconciliation. Kept corrections SHALL amend the documents before round 1. On completion, `no` included, Explore SHALL print the stored documents before round 1.

#### Scenario: Explore question declined

- **WHEN** the user answers `No` to the Explore mode question
- **THEN** no worker SHALL start, no report directory SHALL be opened, nothing expert-related SHALL be written, and the flow SHALL continue to round 1.

#### Scenario: Explore question cancelled

- **WHEN** the user cancels or dismisses the Explore mode question
- **THEN** the answer SHALL NOT count as `no`, Explore SHALL repeat the question, and round 1 SHALL wait.

#### Scenario: Explore question with no valid setting

- **WHEN** Explore has registered the complete crystallized set and `expert.explore` is absent or invalid
- **THEN** it SHALL present the canonical Start options once for that set before round 1.

#### Scenario: No corrections in Explore ask mode

- **WHEN** the Explore checkpoint uses stored or selected `ask` and the expert agent pass finds only findings without corrections
- **THEN** it SHALL report those findings without opening reconciliation.

### Requirement: Findings list before the reconciliation question

Wherever the reconciliation question is asked, including when Explore uses stored or selected `ask`, the coordinator SHALL print the `Recommended:` line and then every finding before the picker, in the conversation language, with identifiers, paths, and severities literal. The `Recommended:` line SHALL name the corrections the coordinator recommends keeping as `Recommended: <ids>`, or read `Recommended: none` when it recommends none. The findings list SHALL order findings `High` → `Medium` → `Low` and by ascending identifier, and SHALL render each finding with the five fields and their order of `@sai/policies/artifact-review-contract.md` § Finding shape: `Identifier`, `Severity`, `Artifact location`, `Issue`, and `Recommended correction`. A finding without a correction SHALL appear in the list and stay outside the decision. The list SHALL live only in the chat: the checkpoint SHALL create no findings file, and the closing report SHALL keep the per-finding detail. A review with no findings SHALL open no reconciliation question and no findings list.

#### Scenario: Ask mode shows the findings before the picker

- **WHEN** the reconciliation question is due
- **THEN** the coordinator SHALL print the `Recommended:` line and the ordered findings list before the reconciliation picker.

#### Scenario: A finding without a correction

- **WHEN** the reconciliation question is due and one of the findings carries no correction
- **THEN** it SHALL appear in the findings list and stay outside the decision.

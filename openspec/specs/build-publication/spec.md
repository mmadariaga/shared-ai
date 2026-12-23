# build-publication Specification

## Purpose
TBD - created by archiving change pr-publication-answer-at-build-start. Update Purpose after archive.

## Requirements

### Requirement: Build start parses the publication argument

The `/sai-build` entry verdict `sai/tools/invocation.js build` SHALL take `--publish` out of the arguments before segment 1 starts, in the separate form and in the attached `--publish=<value>` form; the tool's own help is the single source of the option grammar. It SHALL consume a value only when that value is exactly `yes`, `no`, or `draft`. A bare `--publish` SHALL equal `yes` at the end of the arguments, before another option, or, while no change name was given yet, before the word that becomes the change name, which it SHALL leave in place; any other next word after the change name SHALL end the run as an invalid value. A value other than `yes`, `no`, or `draft`, or a second `--publish`, SHALL end the run before anything is written with exactly `Cannot start /sai-build: --publish takes yes, no or draft.` The coordinator SHALL keep the parsed publication value for the answer below and SHALL pass the resolved `change_name` to segment 1 as a same-session value.

#### Scenario: Invalid publish value ends the run

- **WHEN** `/sai-build my-change --publish later` is invoked
- **THEN** the run ends with `Cannot start /sai-build: --publish takes yes, no or draft.` and writes nothing

#### Scenario: Valid publish value is kept for the answer

- **WHEN** `/sai-build my-change --publish yes` is invoked
- **THEN** the resolved change name is `my-change` and the run holds the publication answer `yes`

#### Scenario: Bare publish equals yes

- **WHEN** `/sai-build my-change --publish` is invoked
- **THEN** the run holds the publication answer `yes` and the resolved change name is `my-change`

#### Scenario: Draft publish value is kept

- **WHEN** `/sai-build my-change --publish draft` is invoked
- **THEN** the run holds the publication answer `draft`

#### Scenario: Attached form is accepted

- **WHEN** `/sai-build --publish=draft my-change` is invoked
- **THEN** the run holds the publication answer `draft` and the resolved change name is `my-change`

#### Scenario: A non-value token stays the change name

- **WHEN** `/sai-build --publish my-change` is invoked and `my-change` is not `yes`, `no`, or `draft`
- **THEN** `--publish` equals `yes` and `my-change` stays the change name

### Requirement: Build resolves the publication answer once at its start

The `/sai-build` coordinator SHALL resolve the publication answer once through the shared read-only Implement inspection after the accepted entry verdict and ownership check, and before the implement segment is loaded. The ownership conflict SHALL still precede the answers and SHALL defer resolution; state discarded with the user's approval SHALL supply no recorded answer, and the resolver SHALL run again on the fresh new state. Only a valid same-run `retry` SHALL reuse the recorded `publication` field of `implement-run@1` in session `implement-{name}`. The coordinator SHALL supply its parsed `--publish` value and allowed values `yes`, `no`, and `draft`. The source order SHALL be the flag, the valid recorded answer of that run, the effective `pr.publishAfterRun` value when it reads `yes` or `no`, and then the question; `ask`, an absent, invalid, or unavailable setting SHALL leave the question pending. Settings SHALL be read once only when needed, returning each resolved value with its source, printing warnings verbatim once per read, and retaining differing-flag replacement notices for Close: every successful `build-open` of Build SHALL rewrite `answers.txt` in its build directory with the current invocation's replacements, empty when there are none, so a reused build directory never carries an earlier invocation's notices, and every closing outcome (completed, stopped on the final verification, segment 1 failed, stopped, or blocked) SHALL print one `Answers:` line listing each replacement as `field: previous → new (flag)` before the stage reports, and nothing when there is none.

The question SHALL be part of Build's single answer round, publication first, with the target context from one `to-pr.js authorization-target` lookup held through the reply. It SHALL name the change, the branch and remote, the destination repository and base when resolved, or the reason it cannot be resolved, and offer `Publish ready request` (`yes`), `Publish draft request` (`draft`), and `Do not publish` (`no`); cancellation rules are those of the Build answer round. Without a native picker but with interactive chat, Build SHALL present the question in its plain-text fallback. On a detached or unreadable HEAD it SHALL ask nothing, record no answer, and report the cause. The answer SHALL authorize only the non-force push and creation or update of the request in the selected state for the authorized target.

#### Scenario: A resumed build reuses the recorded answer

- **WHEN** a `/sai-build` run without `--publish` resumes as a valid `retry` and `implement-run@1` holds `publication: yes`
- **THEN** the run uses `yes` and asks no question

#### Scenario: The setting answers before the question

- **WHEN** no `--publish` argument and no reusable recorded answer exist and `pr.publishAfterRun` reads `no`
- **THEN** the run uses `no` and asks no question

#### Scenario: Nothing answers and the question is asked

- **WHEN** no argument, reusable recorded answer, or `yes`/`no` setting exists on an attached branch
- **THEN** the coordinator asks the publication question once in the Build answer round with the options `Publish ready request`, `Publish draft request`, and `Do not publish`

#### Scenario: A resumed build reuses a recorded draft answer

- **WHEN** a `/sai-build` run without `--publish` resumes as a valid `retry` and `implement-run@1` holds `publication: draft`
- **THEN** the run uses `draft` and asks no question

#### Scenario: A start-over does not reuse a recorded publication answer

- **WHEN** Build inspection classifies the recorded Implement run as start-over and no flag or setting answers publication
- **THEN** the question is pending and the old recorded answer is not reused

### Requirement: Implement run machine carries the publication field

The `implement-run@1` machine SHALL carry the `publication` field and event of the shared run core, SHALL accept exactly `yes`, `no`, and `draft` as its values, and SHALL reject every other value with `publication must be yes or no or draft`, so its run view returns the recorded answer and an explicit later value replaces it. Only `/sai-build` SHALL record that field through its opening operation: a direct `/sai-3-implement` run and `/sai-deep-review` SHALL ask, record, and publish nothing.

#### Scenario: Recorded answer appears in the run view

- **WHEN** `publication` with value `yes` is emitted to `implement-run@1` and `status` is emitted after it
- **THEN** the run view returns `publication: yes`

#### Scenario: Direct implement run publishes nothing

- **WHEN** `/sai-3-implement` runs on its own
- **THEN** it asks no publication question and its `publication` field stays empty

#### Scenario: Draft is a valid and resumable answer

- **WHEN** `publication` with value `draft` is emitted to `implement-run@1` and `status` is emitted after it
- **THEN** the run view returns `publication: draft`

#### Scenario: An unknown value is rejected

- **WHEN** `publication` with value `later` is emitted to `implement-run@1`
- **THEN** the event is rejected with `publication must be yes or no or draft` and no answer is recorded

### Requirement: Build records the answer once in its run state

The `/sai-build` coordinator SHALL record the resolved publication answer, applicable Build fields, and matching publication evidence through one `sai-state build-open` call at the opening boundary before implementation work. It SHALL record the answer with the `publication` field of `implement-run@1` and SHALL NOT record it again, because the build opens no further implementation run. A recorded positive answer SHALL reuse only its matching saved `authorized_target`; a fresh positive answer SHALL pass its held exact target, and a positive answer without a definite target SHALL record no authorization. A detached or unreadable branch with publication pending SHALL leave the answer unrecorded. The run state keeps that answer until the build's Close, and a build SHALL publish with the answer of segment 1.

#### Scenario: Stages carry the answer over

- **WHEN** the expert and review stages run after `build-open` recorded `yes`
- **THEN** the run state still returns `yes` at the build's Close and no second `publication` record is made

#### Scenario: Opening holds the fresh target

- **WHEN** Build opens with a fresh positive publication answer and the held exact target from `authorization-target`
- **THEN** `build-open` records the answer and `publication-target.json` carries that target, and Close receives the same target

#### Scenario: A positive answer without a target authorizes nothing

- **WHEN** Build opens with a positive publication choice but no definite destination
- **THEN** the choice is recorded without authorization evidence and publication at Close is skipped with its reason

### Requirement: The build session stays open until the build's Close

The `implement-{name}` `sai-state` session SHALL stay open across the build's segment and stages: the implement coordinator SHALL skip only its session `close` inside `/sai-build`, and `/sai-build` SHALL close the session at its own Close after the publication step when the run completed. A run that fails, stops, or ends blocked SHALL leave the session open so a rerun finds the recorded answer.

#### Scenario: Interrupted build keeps the session

- **WHEN** a build is interrupted in a stage after segment 1 recorded its answer
- **THEN** the `implement-{name}` session is still open and a rerun reads the recorded answer without asking

### Requirement: Build publishes a request once after its telemetry commit

After the telemetry commit and before the report, a `/sai-build` run that holds the answer `yes` or `draft` and whose segment 1, every stage that ran, and the final verification completed SHALL follow `sai/commands/build/publication.md` once, never between segments. A run with the answer `no`, without an answer, or that fails, stops, or ends blocked SHALL publish nothing.

#### Scenario: No answer publishes nothing

- **WHEN** a completed build holds the answer `no`
- **THEN** nothing is pushed or published and an existing request stays untouched

### Requirement: Build publication runs unattended

The build publication SHALL run unattended and ask nothing, SHALL run the `to-pr` destination, content, non-force `push --unattended`, and `publish --unattended` with the `publish_pr_as_draft` value its caller hands over (`false` for `yes`, `true` for `draft`), and SHALL run no plan-commit step.

#### Scenario: Yes answer publishes a ready request

- **WHEN** a completed build holds the answer `yes` and the branch has an open draft request
- **THEN** after the telemetry commit the branch is pushed without force, the request is updated with `publish_pr_as_draft: false` and marked ready for review, and the report names its URL and ready state

### Requirement: Build publication closes the issue linked to the change

The build publication SHALL send `closing_change` with the completed change name in `query` and `publish`, and SHALL also send the caller's `closing_line` when it hands one over, so the request closes the issue linked to the change; both values SHALL repeat unchanged in `publish`, so the approval digest binds them.

#### Scenario: The published request closes the issue linked to the change

- **WHEN** a completed build publishes a request for a change whose `.openspec.yaml` holds a canonical `backlog_origin`
- **THEN** the `query` proposal carries `closing_change` with the change name, and the published request's closing block carries the origin's `Closes` line

### Requirement: Build publication keeps the requested ready or draft state

A `yes` SHALL publish a request that is ready for review, and a `draft` SHALL create a draft request or keep an open request in its draft or ready state, and SHALL NOT turn an existing ready request back into a draft.

#### Scenario: Draft answer publishes a draft request

- **WHEN** a completed build holds the answer `draft` and the branch has no open request
- **THEN** after the telemetry commit the branch is pushed without force, the request is created with `publish_pr_as_draft: true`, and the report names its URL and draft state

#### Scenario: Draft answer keeps an existing ready request ready

- **WHEN** a completed build holds the answer `draft` and the branch has an open request that is ready for review
- **THEN** the request is updated with `publish_pr_as_draft: true` and stays ready for review

### Requirement: A failed build publication keeps the build completed

A skipped or failed publication SHALL be reported with its reason and SHALL NOT change the build's completed outcome; a confirmed push SHALL stand and nothing SHALL be retried with force. When marking a draft request ready fails or its readback does not show it ready, the report SHALL say that the request stays a draft and why.

#### Scenario: Failed mark-ready keeps the build completed

- **WHEN** the content update succeeds but marking the draft request ready fails
- **THEN** the report says the request stays a draft and why, and the build still ends completed

### Requirement: Build request lists the open stage disagreements and Implement's pending findings

When the build writes the request description (a new request, or an open request it updates or marks ready), the description SHALL carry a `## Pending findings` section, headed in the resolved request language and placed right before `## Out of Scope / Follow-ups`, that lists with identifier, title, and reason the disagreements that the expert and review stages left open after their last round, the defects that the review worker reported without a patch because their fix creates or changes a test or a fixture, the step-review findings of segment 1 that survived their third fix round, and the audit findings segment 1 left open with a deviation. Under `/sai-build`, segment 1's Close SHALL write its step-review and audit findings with their reasons to the build directory before it removes its run directory, so they survive a compaction and reach the publication, merging them with earlier entries by origin, location and issue rather than by their review-local identifier: a matching entry keeps its first identifier, distinct findings with the same identifier stay separate, and only a finding confirmed fixed leaves the file. The coordinator SHALL write the stage disagreements and the review worker's findings to the same file before the stage records its `expert_checkpoint`; a review stage that runs again SHALL, as the one exception, replace the entries an earlier review stage wrote and keep the rest. Excluded findings SHALL stay empty for `/sai-build`.

#### Scenario: Ready request lists pending findings

- **WHEN** a completed build holds the answer `yes`, the expert stage left one disagreement open after its last round, and the review stage left another one open
- **THEN** the published request is ready for review and its description has a `## Pending findings` section that lists both disagreements as pending, each with identifier, title, and reason

#### Scenario: A step-review finding left after its fix rounds is pending

- **WHEN** a completed build holds the answer `yes` and segment 1 left one step-review finding open after its third fix round
- **THEN** the request's `## Pending findings` section lists it with its identifier, title, and reason, even after a compaction removed segment 1's run directory

#### Scenario: A defect that needs a test change is pending

- **WHEN** a completed build holds the answer `yes` and the review worker reported a defect whose fix needs a test change
- **THEN** the request's `## Pending findings` section lists it once with its identifier, title, and reason

### Requirement: Build request omits the section without open disagreements

With no disagreement left open by the expert and review stages, no review-worker finding that needs a test change, and no pending finding of segment 1, the build request description SHALL have no `## Pending findings` section. The request SHALL stay ready for review whether or not the section is present.

#### Scenario: Build with no unresolved finding adds no section

- **WHEN** a completed build holds the answer `yes` and no stage disagreement and no other pending finding stays open
- **THEN** the published request description has no `## Pending findings` section

# deep-review-audit-selection Specification

## Purpose

TBD - created by archiving change deep-review-audit-selection. Update Purpose after archive.

## Requirements

### Requirement: Start asks the audit selection and the expert answer in one round

`/sai-deep-review` without `--unattended` SHALL ask one round at Start with two independent questions: the audit question, always, as a multi-select of Security, Performance, and Accessibility, and the expert review question, only when no source resolves the expert review answer. A cancelled or dismissed audit question SHALL select no audit.

#### Scenario: No source resolves the expert answer

- **WHEN** `/sai-deep-review {name}` runs without `--unattended`, without `--expert-review`, without a recorded rerun answer, and without `expertReview.deepReview`
- **THEN** the Start round asks the expert review question and the audit question together, before anything is written

#### Scenario: A source resolves the expert answer

- **WHEN** `/sai-deep-review {name}` runs without `--unattended` and `--expert-review no` is given
- **THEN** the Start round asks only the audit question and records the answer `no` from the argument

### Requirement: An empty audit selection ends the run before anything is written

When no audit is selected at Start, `/sai-deep-review` SHALL end the run before it writes anything and before it records the expert review answer, with the message `Nothing to review for /sai-deep-review {name}: no audit was selected.`

#### Scenario: Empty selection

- **WHEN** the user selects no audit in the Start round
- **THEN** the run ends at Start, writes no report or record, and prints the nothing-to-review message

### Requirement: Unselected audits do not run

`/sai-deep-review` SHALL run an audit only when the user selected it at Start and the triage activates it. An audit the user did not select SHALL NOT run, even when its triage value is `Yes` or the run has `--full` or `--path`.

#### Scenario: Triage activates an unselected audit

- **WHEN** the triage activates the performance audit and the user did not select performance
- **THEN** the performance audit does not run, and the Close lists it as not selected

### Requirement: Unattended mode asks no question and applies documented defaults

With `--unattended`, `/sai-deep-review` SHALL ask no question from Start to Close. An expert review answer that no source resolves SHALL be `auto`, and the audits SHALL be every audit the triage activates.

#### Scenario: Unattended run without an expert source

- **WHEN** `/sai-deep-review {name} --unattended` runs with no `--expert-review`, no recorded rerun answer, and no `expertReview.deepReview` setting
- **THEN** the run records the expert answer `auto`, runs every triage-activated audit, and asks nothing

### Requirement: Unattended mode rejects an explicit ask

`/sai-deep-review` SHALL reject `--unattended` together with an explicit `ask` given as `--expert-review ask` or `--expert-review=ask`, ending the run at Start with `Cannot start /sai-deep-review: --unattended takes no --expert-review ask.` and writing nothing.

#### Scenario: Contradictory arguments

- **WHEN** the run is given `--unattended --expert-review ask`
- **THEN** the run ends at Start with the argument error and writes nothing

### Requirement: Unattended mode skips the accessibility URL and resolves worker questions

With `--unattended`, `/sai-deep-review` SHALL NOT ask the accessibility URL question. It SHALL take the runtime decline path, answer each audit worker `needs_input` question with the best reading, and apply an `ask` answer from the setting or a rerun record as `auto`.

#### Scenario: Runtime accessibility without a URL

- **WHEN** an unattended run activates the accessibility audit with `--runtime` and no `--url`
- **THEN** no URL question is asked, the runtime part of the accessibility report is marked unavailable, and the best reading of any worker question is kept as an assumption

### Requirement: The Close reports the selection and the defaults

The Close of `/sai-deep-review` SHALL list each audit the user did not select, apart from the audits the triage left inactive. With `--unattended`, the Close SHALL also list each default applied in place of a question and each assumption taken.

#### Scenario: Close with an unselected audit

- **WHEN** a run without `--unattended` completes, the triage activates accessibility, and the user did not select accessibility
- **THEN** the Close lists accessibility under not selected

#### Scenario: Unattended close with a defaulted expert answer

- **WHEN** an unattended run completes with the expert answer defaulted to `auto`
- **THEN** the Close lists the `auto` expert answer and each triage-activated audit selected by default under defaults

### Requirement: A rerun recommends the audits of the reused triage

On a rerun that reuses `review.md`, the audit question of the Start round SHALL mark as recommended each audit whose `Surface touched` value is `Yes`; a new run SHALL mark none. An audit the user did not select SHALL leave its existing report untouched.

#### Scenario: Rerun with a legible review.md

- **WHEN** a rerun reuses a `review.md` whose security value is `Yes` and whose other values are `No`
- **THEN** the audit question marks security as recommended, and an existing `performance.md` stays untouched when performance is not selected

### Requirement: Unattended mode stops at a segment escalation

With `--unattended`, an obstacle escalation of the review or fix segment SHALL NOT reach the user: the run SHALL take the path of a dismissed escalation question, print the segment's report with a line naming the escalation, end without a closing line, and keep its temporary commits for a rerun.

#### Scenario: Fix segment exhausts an obstacle budget

- **WHEN** an unattended run's fix segment exhausts the budget of an obstacle
- **THEN** no question is asked, the run stops without a final commit, and its temporary commits stay for a rerun

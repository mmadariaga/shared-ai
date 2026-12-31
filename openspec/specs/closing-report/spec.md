# closing-report Specification

## Purpose

TBD - created by archiving change unified-closing-report. Update Purpose after archive.

## Requirements

### Requirement: Shared two-block closing report

Each build command (`/sai-direct-build`, `/sai-plan`, `/sai-build`) SHALL end with one final report that has two blocks in this order: `status`, then `Next step`.

#### Scenario: Two blocks in order

- **WHEN** a build command reaches its terminal close
- **THEN** the report prints the `status` block first and the `Next step` block second, and no other block

#### Scenario: No Execution details or change summary

- **WHEN** a build command prints its final report
- **THEN** the report contains no "Execution details" block and no "What the change does" summary

### Requirement: Status states the outcome first

The `status` block SHALL open with exactly one state: `ok`, `ok with warnings`, or `stopped`, and SHALL list the warnings below it from least to most important.

#### Scenario: Completed without warnings

- **WHEN** the command completes and no warning is known
- **THEN** the `status` block opens with `ok`

#### Scenario: Completed with warnings

- **WHEN** the command completes and at least one warning is known
- **THEN** the `status` block opens with `ok with warnings` and lists each warning as one short line, least important first

#### Scenario: Stopped run

- **WHEN** the command fails, is cancelled, is blocked, or leaves an escalation unanswered, even before the first stage
- **THEN** the `status` block opens with `stopped`, gives the cause first, and then lists the remaining warnings, including every uncovered part

#### Scenario: Build answer replacements

- **WHEN** `/sai-build` has answer overrides for this invocation
- **THEN** `Answers:` appears inside `status` after the state and any stop cause, before warnings

### Requirement: Last line states the state and the action

The final line of the report SHALL state the state and the required action in one sentence, and SHALL replace the former completion literals of the three commands.

#### Scenario: Completion line

- **WHEN** a build command completes
- **THEN** the last line has the form `<Command> ok: <action>.` or `<Command> ok with warnings: <action>.`, with `<Command>` set to `Direct build`, `Plan`, or `Build`

#### Scenario: Stop line

- **WHEN** a build command stops
- **THEN** the last line has the form `<Command> stopped: <recovery action>.`

### Requirement: Next step names the decision or the publication action

The `Next step` block SHALL hold the decision to review, when one exists, and the action. When a pull request exists, it SHALL include the pull request link. On completion without a published pull request, the final action SHALL name the local branch, the local commit and `/to-pr`, substituting detached HEAD or no new commit for each unavailable fact. On a stop the action SHALL give the recovery command instead of publication guidance.

#### Scenario: Completed with a pull request

- **WHEN** a run completes and a pull request exists
- **THEN** the `Next step` block gives the pull request link and any decision to review

#### Scenario: Completed without a pull request

- **WHEN** a run completes on a branch with a new commit and no pull request is published
- **THEN** the `Next step` block names the local branch and the local commit and names `/to-pr` as the publication command

#### Scenario: Stop with uncovered work and no pull request

- **WHEN** a run stops with uncovered work and no pull request
- **THEN** it ends with recovery rather than `/to-pr`; Direct Build distinguishes a fresh restart from a manual command for remaining work

### Requirement: Warnings include uncovered work and actionable incidents

The report SHALL identify every uncovered part of the work as a warning. A tool gap named under the tool source rule SHALL be a warning even when it changes no result and needs no user action. Each reason that `/sai-plan` recorded for a missing receipt SHALL be a warning under the same terms. Other warnings, including tool incidents and telemetry, SHALL appear only when they change the result or require user action. The stage reports of `/sai-build` SHALL feed the warnings and the decision to review instead of printing as blocks of their own.

#### Scenario: Routine telemetry omitted

- **WHEN** telemetry is recorded and neither changes the result nor needs user action
- **THEN** the report omits the telemetry line

#### Scenario: Stage reports feed warnings

- **WHEN** `/sai-build` completes its segment, expert, and review stages
- **THEN** applicable warnings and review decisions come from the stage results, and no stage report prints as a separate block

#### Scenario: Tool gap named

- **WHEN** an agent named a tool gap during the run, and the gap changes no result and needs no user action
- **THEN** the report lists the gap as one warning line naming the tool and the missing information

#### Scenario: Missing receipt reason listed

- **WHEN** a `/sai-plan` run recorded the reason of a missing receipt and the coordinator's own run of the check passed
- **THEN** the report lists the reason as one warning line with its check and producer

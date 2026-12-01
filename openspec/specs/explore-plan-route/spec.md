# explore-plan-route Specification

## Purpose

Define how the `/sai-explore` **Plan - Unattended** route runs the `/sai-plan` coordinator as a routed subagent with a clean context, and how explore drives its slice machine, escalations, close, and stop from that coordinator's reports.

## Requirements

### Requirement: The route creates the plan coordinator as a routed subagent

On a **Plan - Unattended** selection, explore SHALL export the slice's stored document, open a report directory, fetch the plan-coordinator binding, and create the `sai-plan-coordinator` agent through it. The creation dispatch SHALL carry only the ready prompt; the next message to that coordinator SHALL carry only `--document-file`, `--document-hash`, the resolved `--publish`, `--build-publish`, and `--expert-review`, and the `--report-dir` line. Explore SHALL pass nothing else.

#### Scenario: the coordinator receives only the document and the resolved answers

- **WHEN** explore dispatches a **Plan - Unattended** run for a slice
- **THEN** the coordinator's task message carries the exported document file and hash, the publication answer, the build hint value, the expert review answer, and its report directory line, and carries no exploration conversation

#### Scenario: the export fails before any dispatch

- **WHEN** the stored-document export returns `BLOCK_NOT_FOUND` or `BLOCK_EXPORT_FAILED`
- **THEN** explore creates no coordinator and escalates with options that include retrying the export and re-emitting the document

### Requirement: Coordinator reports drive the slice machine

Explore SHALL map each accepted coordinator report to its own `explore-slice@1` transition. A `progress-sai-1.yaml` report SHALL emit `{intent: complete}` for the spec segment and consume the returned stage; a `progress-sai-2.yaml` report SHALL do the same for design. After each recorded transition explore SHALL continue the same coordinator, which starts the next segment or its close only on that continuation. A `failed` or `cancelled` report SHALL be processed, then emit `{intent: fail}` and park the slice. A rejected `complete` emit or a degraded store SHALL end the coordinator and hold the stage.

#### Scenario: the spec segment report advances the slice

- **WHEN** the coordinator's `progress-sai-1.yaml` report is accepted
- **THEN** explore emits `{intent: complete}` for the spec segment and starts the design step only from the consumed stage

#### Scenario: a non-clean report parks the slice

- **WHEN** the coordinator reports `failed` or `cancelled`
- **THEN** explore processes the report, emits `{intent: fail}`, and starts no later segment

### Requirement: Explore relays escalations to the same coordinator

When the coordinator reports `needs_input`, explore SHALL present its question and options through the native picker, wait for the user's answer, and continue the same coordinator with that answer and the next report name. A dismissed question SHALL end the run as a stop, and the coordinator's `cancelled` report SHALL then be processed as a non-clean ending.

#### Scenario: an escalation reaches the user and returns

- **WHEN** the coordinator returns a `needs_input` report
- **THEN** explore shows the question and options, waits, and sends the answer back to the same coordinator without starting another one

#### Scenario: a dismissed escalation ends the run

- **WHEN** the user dismisses the coordinator's question
- **THEN** explore ends the run and processes the coordinator's `cancelled` report as a non-clean ending

### Requirement: The route prints the coordinator's close verbatim

On a `completed` report, explore SHALL print the `closing_report` and `build_command` values as received, then run its existing close in review → build → next-slice order and print the coordinator's build command as the only build command line of the turn. On a non-clean ending, explore SHALL print the `closing_report` the report carries and one localized guidance line naming a fresh **Plan - Unattended** selection and the standalone spec and design commands.

#### Scenario: the completed close is printed as received

- **WHEN** the coordinator's `completed` report is accepted
- **THEN** explore prints its `closing_report` and `build_command` unchanged before the route close

#### Scenario: a stopped run prints the report it carries

- **WHEN** a segment failure or an unanswered escalation ends the run
- **THEN** explore prints the `closing_report` of that report and the localized next-step guidance, and prints no build command

### Requirement: Stopping, abandoning, or retrying ends the coordinator first

Stopping or abandoning the route, and every retry that replaces the run, SHALL send the coordinator an abort continuation that ends its workers and helpers and answers `cancelled`. Explore SHALL wait for that `cancelled` report, then dispose the coordinator and close its report directory. A retry SHALL create a new coordinator that resumes from the artifacts on disk. No agent SHALL stay alive at any level.

#### Scenario: an abandoned route leaves no live agent

- **WHEN** the user stops or abandons a **Plan - Unattended** run
- **THEN** explore sends the abort continuation, waits for the `cancelled` report, disposes the coordinator, and closes its report directory

#### Scenario: a retry replaces the coordinator

- **WHEN** a stopped slice is retried with a fresh **Plan - Unattended** selection
- **THEN** explore ends any coordinator still alive for that slice before creating the new one

### Requirement: A refused subagent depth stops the route with a notice

When opencode refuses the coordinator creation with `Subagent depth limit reached`, explore SHALL print one notice naming `experimental.subagent_depth` and the value 3 it needs, close the coordinator report directory, emit `{intent: fail}`, clear `active_change`, and stop the route, so a later selection retries the slice. Explore SHALL NOT fall back to following the coordinator in the explore session.

#### Scenario: opencode refuses the third nesting level

- **WHEN** the coordinator creation fails with `Subagent depth limit reached`
- **THEN** explore prints the notice naming the setting and value 3, closes the report directory, and dispatches no in-session fallback

### Requirement: The route records its telemetry under its own command

The **Plan - Unattended** route's change telemetry SHALL be recorded by the routed coordinator in subagent mode with `--command sai-explore-plan` and `--run-dir` set to the run directory, at the plan close, before the closing line, and only under the conditions the change telemetry policy states.

#### Scenario: the subagent records the route telemetry

- **WHEN** a **Plan - Unattended** slice closes with change telemetry enabled
- **THEN** the coordinator records it with `--command sai-explore-plan` and its run directory before the closing line

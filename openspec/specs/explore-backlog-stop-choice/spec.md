# explore-backlog-stop-choice Specification

## Purpose

TBD - created by archiving change backlog-question-carries-stop-choice. Update Purpose after archive.

## Requirements

### Requirement: The backlog question offers four stop and publication choices
The backlog question after crystallization SHALL offer exactly four options, in this order: `Publish and continue with implementation` (`publish-continue`), `Publish and stop` (`publish-stop`), `Do not publish and continue with implementation` (`skip-continue`), and `Do not publish and stop` (`skip-stop`).

#### Scenario: Backlog question shows four options in order
- **WHEN** crystallization completes in `/sai-explore`
- **THEN** the backlog question is shown with the four options in the stated order

### Requirement: Stopping without publishing is chosen in the backlog question
Choosing `Do not publish and stop` SHALL publish nothing, SHALL show no route question, and SHALL NOT open the leave selector. The command SHALL run its terminal close and print, as its last output, that no backlog item was published. The output SHALL cite no command and SHALL NOT ask for a new `/sai-explore` invocation. A later message in the same chat SHALL NOT present the route picker.

#### Scenario: Do not publish and stop closes the exploration
- **WHEN** the user chooses `Do not publish and stop`
- **THEN** no backlog item is published, no route question is shown, and the last output states that no backlog item was published and cites no command

### Requirement: The route question offers only the routes that start work
The route question SHALL offer exactly `Direct build` and `Plan`, and SHALL NOT offer a `Parar` option.

#### Scenario: Route question has two options
- **WHEN** the route question is shown after the backlog question
- **THEN** it offers `Direct build` and `Plan` only

### Requirement: The backlog question is always shown
The backlog question SHALL be shown after crystallization even when the context would otherwise settle it, so that the stop option always exists.

#### Scenario: Settled context still shows the backlog question
- **WHEN** a published state or a linked issue without changes would otherwise settle the backlog choice
- **THEN** the backlog question is still shown with all four options

### Requirement: Free-text answers map to exactly one backlog value
A free-text answer to the backlog question SHALL map to exactly one of the four values: a bare affirmative to `publish-continue`, a request to only publish or only report to `publish-stop`, a decline to publish that asks to continue to `skip-continue`, and a request to stop without publishing to `skip-stop`. A plain decline that does not say whether to continue or stop SHALL be clarified, and the question SHALL stay pending.

#### Scenario: Ambiguous decline keeps the question pending
- **WHEN** the user answers the backlog question with a plain decline that does not say whether to continue or stop
- **THEN** the answer is clarified and the backlog question stays pending

#### Scenario: Request to stop without publishing maps to skip-stop
- **WHEN** the user answers the backlog question with a request to stop without publishing
- **THEN** the answer maps to `skip-stop`

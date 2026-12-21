# explore-route-choice Specification

## Purpose
TBD - created by archiving change defer-explore-route-until-visible-crystallization. Update Purpose after archive.

## Requirements

### Requirement: Route choice waits for a complete crystallization inventory

After recording and displaying the complete ordered inventory, the selector SHALL run the expert checkpoint and resolve the backlog answer before presenting any route question. `publish-stop` SHALL close without that question. Only a later valid Plan or Direct build picker answer SHALL emit `intent: route-choice` in `waiting`.

#### Scenario: Later reply opens route interpretation

- **WHEN** the complete document set is visible, ordered inventory recording succeeds, and the native picker later returns a Plan or Direct build label
- **THEN** Explore emits `intent: route-choice`, follows the selector pointer, and interprets only that recorded picker identity to print the matching hand-off without dispatch

#### Scenario: Premature route input is rejected

- **WHEN** a Plan or Direct build intent arrives before complete inventory recording or before the valid picker answer has unlocked route-choice
- **THEN** the machine rejects it with the applicable closed rejection and starts no route

#### Scenario: Picker follows the optional rounds

- **WHEN** inventory recording succeeds with no active slice and the backlog question can still be asked
- **THEN** the route question is presented only after the backlog answer resolves to continue, and no route starts until a later valid picker answer

### Requirement: Later route replies recognize exactly one fixed route

The route-choice capability SHALL present exactly one native single-select route question with the fixed labels `Direct build`, `Plan`, and `Parar`, in that order, after the backlog disposition permits continuation. Exactly one of the first two labels SHALL carry the suffix ` (Recommended)`. No route-specific question joins the route question in Explore: the user starts each slice independently. Claude Code SHALL use `AskUserQuestion` and opencode SHALL use the `question` tool. Their stable identities SHALL remain `direct-build`, `plan`, and `stop`. Only an exact returned fixed label, with or without the suffix, SHALL map to an identity. A cancelled, absent, `Other` or free-text, ambiguous, or multi-route response SHALL select no route and SHALL preserve the waiting inventory.

#### Scenario: Clear Plan reply

- **WHEN** the native picker returns exactly `Plan`
- **THEN** Explore records `plan`, prints the hand-off, and dispatches nothing

#### Scenario: Ambiguous reply

- **WHEN** the picker is cancelled, absent, returns free text, or does not map to exactly one fixed label
- **THEN** Explore emits no route intent and presents no delegated work

#### Scenario: Continuation question shares the round 3 call

- **WHEN** the native picker returns exactly `Direct build`
- **THEN** Explore prints the `/sai-direct-build` hand-off and asks no continuation question

#### Scenario: Publication question shares the round 3 call

- **WHEN** the native picker returns exactly `Direct build`
- **THEN** no publication question joins a batch in Explore, and the publication approval is asked only under the backlog answer

#### Scenario: Base question joins round 3

- **WHEN** the native picker returns exactly `Direct build`
- **THEN** Explore asks no branch base question, because the branch and its base belong to the `/sai-direct-build` run

### Requirement: Explicit route choice remains the delegated-write gate

A valid native picker answer SHALL remain the sole route-selection authorization. A valid `Direct build` answer SHALL print the `/sai-direct-build` hand-off and SHALL start no worker and authorize no delegated write in Explore. A valid `Plan` answer SHALL print the `/sai-plan` hand-off, dispatch no worker, and authorize no delegated write. `Parar` SHALL start no route. Fast-track SHALL not bypass the picker answer or auto-select a route.

#### Scenario: Manual reply does not dispatch

- **WHEN** the native picker returns exactly `Plan`
- **THEN** Explore prints the Plan hand-off without a worker dispatch or delegated write

#### Scenario: Fast-track still waits

- **WHEN** fast-track is active after the crystallization close and the picker has only been presented
- **THEN** no route starts until a later valid picker answer is returned

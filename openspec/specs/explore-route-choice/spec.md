# explore-route-choice Specification

## Purpose
TBD - created by archiving change defer-explore-route-until-visible-crystallization. Update Purpose after archive.

## Requirements

### Requirement: Route choice waits for a complete crystallization inventory

The Explore route-choice capability SHALL accept route input only after the shared crystallization close has displayed the complete ordered change-document set, successfully recorded its inventory, and entered `waiting`. When no slice is active, the successful inventory result SHALL return `next.follow: sai/commands/explore/steps/route-selector.md`, and the selector SHALL start its shared batch — backlog question, conditional assignment question, and route question — in that same assistant turn. Picker presentation SHALL not emit `intent: route-choice`, a route intent, or dispatch work. Only a valid picker answer returned in a later turn SHALL emit `intent: route-choice` and expose route processing. If a slice remains active, its own pointer SHALL remain authoritative and the new shared batch SHALL wait until that slice closes.

#### Scenario: Later reply opens route interpretation

- **WHEN** the complete document set is visible, ordered inventory recording succeeds, and the native picker later returns exactly one fixed route label
- **THEN** Explore emits `intent: route-choice`, follows the selector pointer, and interprets only that recorded picker identity before dispatching the matching route

#### Scenario: Premature route input is rejected

- **WHEN** a Plan or Direct build intent arrives before complete inventory recording or before the valid picker answer has unlocked route-choice
- **THEN** the machine rejects it with the applicable closed rejection and starts no route

#### Scenario: Picker follows the optional rounds

- **WHEN** inventory recording succeeds with no active slice and the backlog question can still be asked
- **THEN** the route question is presented in the shared batch only after the backlog and assignment answers resolve, and no route starts until a later valid picker answer

### Requirement: Later route replies recognize exactly one fixed route

The route-choice capability SHALL present exactly one native single-select route question with the fixed labels `Direct build`, `Plan`, and `Parar`, in that order, as part of the shared batch under `sai/policies/question-rounds.md`; the conditional Direct Build continuation question, branch base question, and publication question SHALL join only the separate Direct Build batch after the route answer. Claude Code SHALL use `AskUserQuestion` and opencode SHALL use the `question` tool. Their stable identities SHALL remain `direct-build`, `plan`, and `stop`. Only an exact returned fixed label SHALL map to an identity. A cancelled, absent, `Other` or free-text, ambiguous, or multi-route response SHALL select no route and SHALL preserve the waiting inventory.

#### Scenario: Clear Plan reply

- **WHEN** the native picker returns exactly `Plan`
- **THEN** Explore records `plan`, prints the hand-off, and dispatches nothing

#### Scenario: Ambiguous reply

- **WHEN** the picker is cancelled, absent, returns free text, or does not map to exactly one fixed label
- **THEN** Explore keeps `route_choice_reply_pending` true, emits no route intent, and presents no delegated work

#### Scenario: Continuation question shares the round 3 call

- **WHEN** the Direct Build batch is presented for a set with more than one pending slice
- **THEN** the route question is no longer part of that batch, and the continuation question is a separate question of the Direct Build batch

#### Scenario: Publication question shares the round 3 call

- **WHEN** the first Direct Build batch of a set is presented and nothing resolves the publication answer
- **THEN** the publication question is a separate question of that batch

#### Scenario: Base question joins round 3

- **WHEN** the Direct Build batch is presented while a branch is pending
- **THEN** the branch base question is a separate question of that batch, placed immediately before the publication question

### Requirement: Explicit route choice remains the delegated-write gate

A valid native picker answer SHALL remain the sole route-selection authorization. A valid `Direct build` answer SHALL authorize the existing Direct Build dispatch and exactly two pre-authorized local commits within its closed orders: the archived change and its change telemetry. A valid `Plan` answer SHALL print the hand-off, dispatch no worker, and authorize no delegated write. `Parar` SHALL start no route. Fast-track SHALL not bypass the picker answer or auto-select a route.

#### Scenario: Manual reply does not dispatch

- **WHEN** the native picker returns exactly `Plan`
- **THEN** Explore prints the Plan hand-off without a worker dispatch or delegated write

#### Scenario: Fast-track still waits

- **WHEN** fast-track is active after the crystallization close and the picker has only been presented
- **THEN** no route starts until a later valid picker answer is returned

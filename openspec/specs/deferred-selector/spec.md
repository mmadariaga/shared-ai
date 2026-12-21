# deferred-selector Specification

## Purpose
TBD - created by archiving change explore-deferred-route-todo. Update Purpose after archive.

## Requirements

### Requirement: Deferred route choice served by idle via next follow

After a successful inventory emit, the machine SHALL enter `waiting` and return `next.follow: sai/commands/explore/steps/route-selector.md`. After document display and the expert checkpoint, the selector SHALL resolve the backlog disposition before presenting the route question and SHALL omit that question on `publish-stop`. Only a later valid Plan or Direct build picker answer SHALL emit `intent: route-choice` and print the hand-off. Fast-track SHALL never auto-select a route or skip a required question.

#### Scenario: Idle with pending presents choice before dispatch

- **WHEN** crystallization concludes with same-turn document emission, at least one pending slice, and no active route running
- **THEN** the machine records the inventory and returns the selector pointer; presenting a route question authorizes no hand-off

### Requirement: Deferred choice presentation with fixed titles and identities

The deferred choice SHALL be presented as one native single-select picker with exactly three fixed labels: `Direct build`, `Plan`, and `Parar`. Their stable machine-readable identities SHALL be `direct-build`, `plan`, and `stop`. Claude Code SHALL use `AskUserQuestion` and opencode SHALL use the `question` tool. Only the exact returned fixed label SHALL map to an identity. A typed route name outside the picker, cancelled picker, absent response, `Other` or free-text answer, or response that maps to zero or multiple labels SHALL be ambiguous and SHALL not select a route.

#### Scenario: Choice presents three fixed routes via picker

- **WHEN** the selector is reached after successful inventory recording with a pending slice
- **THEN** it presents the three fixed options in order and starts no route until one exact picker label is returned later

### Requirement: Deterministic choice over pending set with retryable failure

Deterministic hand-off selection SHALL use only the first pending slice in crystallization order and SHALL not present a slice-name picker or Cancel. Explore runs no route, so every slice stays pending and no answer marks one, and no failed, cancelled, or parked route state exists. After `Parar` then `Stay`, Explore SHALL repeat only the route question and SHALL print the chosen hand-off without another question if the user selects either implementation route. A material idea change before choice SHALL invalidate the crystallized set and restart at Explore change.

#### Scenario: Multi-slice set resolves one slice and preserves the rest

- **WHEN** multiple uncompleted slices remain and the route answer is valid
- **THEN** the hand-off applies only to the first pending slice in emission order with no slice-name picker or Cancel, and the remaining slices stay pending

#### Scenario: Ordered choice preserves remaining pending slices

- **WHEN** the first pending slice has been handed off with others still pending
- **THEN** Explore tells the user to repeat the procedure in a new chat for the next slice after finishing this one and ends without chaining or resuming slices

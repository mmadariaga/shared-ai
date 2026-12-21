# explore-route-picker Specification

## Purpose

Offer the crystallization-close route choice — Direct build, Plan, or Parar — through one native picker, and make an exact picker answer the only authorization for route work.

## Requirements

### Requirement: The crystallization close offers exactly three routes

After inventory recording, document display and the expert checkpoint, `/sai-explore` SHALL offer the route picker only if the backlog disposition permits continuation. The native single-select picker SHALL offer exactly three options with the fixed labels `Direct build`, `Plan`, and `Parar` in that order and the stable identities `direct-build`, `plan`, and `stop`. Exactly one of the first two labels SHALL carry the suffix ` (Recommended)`, and `Parar` SHALL never carry it. The labels and identities SHALL stay identical on Claude Code and opencode, and `Parar` SHALL start no route.

#### Scenario: The picker presents the three routes

- **WHEN** the backlog disposition allows the route question after crystallization
- **THEN** the picker presents `Direct build`, `Plan`, and `Parar` in that order, and no route starts before a later valid answer

#### Scenario: A typed route name selects nothing

- **WHEN** the user types a route name as free text instead of selecting a picker option
- **THEN** no route is selected and the picker is presented again

### Requirement: Only an exact picker answer selects a route

Only the exact fixed label returned by the native picker, with or without the ` (Recommended)` suffix, SHALL select a route, and its stable identity SHALL be the recorded route answer. A cancelled, absent, free-text, `Other`, or ambiguous answer SHALL select no route and SHALL preserve the pending choice; a later reply SHALL require a fresh picker answer.

#### Scenario: A cancelled picker keeps the route pending

- **WHEN** the picker is cancelled or dismissed
- **THEN** Explore records no route, dispatches nothing, and presents a fresh picker on the next turn

#### Scenario: The recorded identity drives the route

- **WHEN** the picker returns the fixed `Plan` label
- **THEN** Explore records the identity `plan` and starts no worker

### Requirement: Route selection is the delegated-work gate

Presenting the picker SHALL authorize no work. A selected `Direct build` SHALL print the `/sai-direct-build` hand-off and start no worker, branch, or publication action in Explore. A selected `Plan` SHALL only print the hand-off and authorize no dispatch. `Parar` SHALL open the leave selector and start no route. Fast-track SHALL not select, skip, or auto-answer the picker.

#### Scenario: No route starts from presentation

- **WHEN** the picker is displayed
- **THEN** no route intent is emitted and no worker, branch, or publication action starts

#### Scenario: Fast-track still requires the answer

- **WHEN** fast-track is active at crystallization close
- **THEN** the picker still waits for an explicit answer and no route is auto-selected

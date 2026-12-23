# explore-pipeline-selector Specification

## Purpose

Define the crystallization-close selector that explicitly authorizes supervised pipeline execution.

## Requirements

### Requirement: Crystallization-close selector presents stable route titles

The deferred route choice SHALL present exactly three options in one native single-select picker with the fixed labels `Direct build`, `Plan`, and `Parar`, in that order. Their machine-readable route identities MUST remain `direct-build`, `plan`, and `stop`. Claude Code SHALL use `AskUserQuestion` and opencode SHALL use the `question` tool. Only an exact returned picker label SHALL select a route; typed text outside the picker, cancellation, an absent response, `Other` or free-text, and answers that map to zero or multiple options SHALL select no route.

#### Scenario: Selector presents the three continuation routes

- **WHEN** the native picker returns exactly one of the three fixed labels
- **THEN** the matching route identity is selected without adding aliases or changing downstream dispatch behavior

### Requirement: Emit the crystallization-close selector

`sai-explore` SHALL successfully record `recordedList` for the complete change document or documents, and then follow the returned selector pointer so the expert checkpoint can start in that assistant turn and display the documents when it completes. It SHALL not emit `route-choice`, select a route, or print a hand-off in that turn. On a later turn, after a valid picker answer that maps to `Direct build` or `Plan`, Explore SHALL emit `{intent: route-choice}` to `explore-slice@1`, follow the returned pointer, and interpret only the recorded picker identity to print the matching hand-off.

#### Scenario: the split selector closes crystallization

- **WHEN** a single-change or sliced crystallization turn reaches its close with same-turn documents
- **THEN** the turn records inventory before picker presentation, and a later valid picker answer activates the route-selector step without dispatching before validation

### Requirement: Preserve explicit gating

Fast-track SHALL not auto-select `Direct build` or `Plan` and SHALL not suppress route-choice neutrality after document emission or picker presentation. Route context and descriptions SHALL follow language localization while `Direct build`, `Plan`, `Parar`, `/sai-plan`, and `review-loop` remain English literals.

#### Scenario: fast-track does not bypass route selection

- **WHEN** fast-track is active at crystallization close
- **THEN** the native picker remains required with no auto-selection, no emission-turn hand-off, and unchanged command literals

### Requirement: Obsolete token forms dispatch nothing

No token or dominant-intent form SHALL dispatch supervision. When a user sends or discusses the retired `start-pipeline` token, explore SHALL perform no token-based dispatch; supervised execution remains reachable only through selector re-emission or manual continuation.

#### Scenario: obsolete token is sent

- **WHEN** a user sends or discusses `start-pipeline` after crystallization
- **THEN** explore performs no token-based dispatch and requires selector re-emission or manual continuation.

### Requirement: Selector fires once at end only with same-turn block

The pipeline selector SHALL be presented only after same-turn block emission and successful ordered inventory recording. It SHALL present the native picker at the end of that assistant turn, but SHALL not emit `route-choice`, interpret a route, or dispatch before a later valid picker answer. It SHALL not fire when no complete same-turn block exists.

#### Scenario: Selector gated on same-turn block

- **WHEN** a crystallization turn ends with same-turn blocks and no emission-turn handoff
- **THEN** the native route picker is presented only after inventory recording, and a later valid picker answer is required before route interpretation

### Requirement: Re-crystallization clears completed state

A crystallization turn that re-emits an already-routed change name with a changed block SHALL, through the block emit that replaces the `explore-slice@1` inventory, leave that name pending again, because the machine keeps completion only for slices whose stored hash is unchanged, so a later Plan - Unattended selection follows `/sai-plan` with the newly emitted block instead of acknowledging the change as completed. Whether the spec segment runs SHALL be decided by `/sai-plan` from the disk: existing `proposal.md` and specs count as a done spec segment and are not rewritten by the block.

#### Scenario: a completed change is re-crystallized

- **WHEN** a completed change name is re-emitted with a changed block by a later crystallization turn and the user selects Plan - Unattended
- **THEN** explore follows `/sai-plan` with the newly emitted block reference and does not acknowledge the change as already completed

#### Scenario: a change with specs on disk is re-crystallized

- **WHEN** a re-emitted change already has `proposal.md` and specs on disk and the user selects Plan - Unattended
- **THEN** `/sai-plan` counts the spec segment as done and runs the design segment without rewriting the specs

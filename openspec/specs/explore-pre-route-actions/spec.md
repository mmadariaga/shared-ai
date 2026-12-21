# explore-pre-route-actions Specification

## Purpose
Define the optional backlog and local branch preparation workflows offered after crystallized proposal display and before explicit implementation route selection.

## Requirements

### Requirement: Resolve optional action replies without selecting an implementation route

A Yes or clear free-text request to perform the current action SHALL record that action's Yes with the user's instructions. A No or clear free-text decline SHALL skip only the current action and leave out the round 2 question that depends on it (the publication question for the backlog). For the backlog question, `skip-continue` SHALL be the decline, and a free-text answer SHALL map by intent to exactly one of its three stable values: a bare affirmative such as “yes” SHALL map to `publish-continue`, a request to only report or only publish SHALL map to `publish-stop`, and a plain decline SHALL map to `skip-continue`. A clarification request or ambiguous intent SHALL leave the current action pending until intent is resolved, without executing it; an ambiguous backlog answer SHALL be clarified while the backlog question stays pending. Empty, absent, or cancelled question responses SHALL remain unresolved. Free text at an optional action SHALL NOT select an implementation route. A reply that materially revises the idea SHALL follow the existing material-change rule before action classification.

#### Scenario: Backlog action is declined

- **WHEN** the user answers `skip-continue` to the backlog question
- **THEN** Explore skips backlog capture only, leaves out the publication question, and selects no implementation route

#### Scenario: Branch action is declined

- **WHEN** the route picker is presented
- **THEN** it carries no branch question, and Explore prepares no branch and no base

#### Scenario: Free text clearly requests the action

- **WHEN** free text clearly requests the backlog action and supplies instructions
- **THEN** Explore records that action's Yes with those instructions and does not interpret that reply as an implementation route selection

#### Scenario: Free text needs clarification

- **WHEN** the user requests clarification or provides ambiguous intent for an optional action
- **THEN** Explore answers or clarifies and keeps that action pending until intent is resolved before execution

#### Scenario: Optional question receives no resolved answer

- **WHEN** the optional question response is empty, absent, or cancelled
- **THEN** Explore keeps the question pending without treating it as Yes, No, or a route choice

#### Scenario: Bare affirmative to the backlog question

- **WHEN** the user answers the backlog question with the free text “yes”
- **THEN** Explore records the backlog answer `publish-continue`

#### Scenario: Free text asks only to report the issue

- **WHEN** the user answers the backlog question with free text that asks only to report or only to publish the proposal
- **THEN** Explore records the backlog answer `publish-stop`

#### Scenario: Free text plainly declines the backlog action

- **WHEN** the user answers the backlog question with a plain decline in free text
- **THEN** Explore records the backlog answer `skip-continue`

#### Scenario: Ambiguous free-text backlog answer

- **WHEN** the user answers the backlog question with free text whose intent maps to none or to more than one of `publish-continue`, `publish-stop`, and `skip-continue`
- **THEN** Explore clarifies the intent, records no backlog answer, and keeps the backlog question pending

### Requirement: Existing skills own accepted optional workflows

On backlog acceptance, Explore SHALL invoke the installed `to-backlog` skill in the current conversation with the complete crystallized context and user instructions to prepare the publication proposal without publishing, present that proposal's confirmation as the publication approval, and hand the explicit answer back as a supplied answer bound to that proposal. Explore SHALL NOT invoke `new-change-branch`, SHALL NOT name a branch, and SHALL NOT prepare bases; branch creation belongs to the `/sai-direct-build` run. Each skill SHALL retain its scope, naming, validation, execution, errors, and cancellation handling. Explore SHALL NOT duplicate those rules or treat backlog acceptance as publication confirmation, or a link as an origin decision. Explore SHALL wait for the skill's close, including a no-change, error, or cancellation close, before the next dependent action. Missing or denied skill access SHALL leave the action pending while Explore reports the blocker and asks whether to retry or skip; it SHALL NOT substitute its own mechanics.

#### Scenario: Backlog workflow is accepted

- **WHEN** the user accepts backlog capture in the appropriate picker
- **THEN** Explore has `to-backlog` prepare the proposal without publishing, asks its confirmation as the publication approval, and publishes only through a supplied answer bound to that proposal

#### Scenario: Branch workflow is accepted

- **WHEN** the route answer is `Direct build`
- **THEN** Explore prints the `/sai-direct-build` hand-off, invokes no `new-change-branch` skill, and prepares no base

#### Scenario: Shared strategy names the branch from the principal issue

- **WHEN** a slice set is crystallized and the route answer is `Direct build`
- **THEN** Explore invokes no `new-change-branch` skill, and the `/sai-direct-build` run names its own branch

#### Scenario: Skill pauses for input

- **WHEN** an accepted skill asks for input outside a round before closing
- **THEN** Explore keeps the current action pending and resumes that workflow rather than opening another question

#### Scenario: Skill closes without performing its operation

- **WHEN** an accepted skill finishes with its own no-change, error, or cancellation close
- **THEN** Explore treats that invocation as finished and proceeds to the next dependent action or, after the backlog action finishes, the route picker

#### Scenario: Skill access is unavailable

- **WHEN** an accepted skill is missing or access to it is denied
- **THEN** Explore keeps the action pending, reports the blocker, and asks whether to retry or explicitly skip without implementing replacement mechanics

### Requirement: Track optional action completion per crystallized set

Explore SHALL maintain the current optional action and completion state in conversation state for the crystallized set (the `set` of the `explore-slice@1` run view). It SHALL run the sequence once for that set and reset completion when a new crystallization replaces it. A picker retry, Manual re-presentation, or later slice SHALL NOT repeat completed actions. An active slice SHALL retain its authoritative route pointer and defer new optional questions until it closes.

#### Scenario: Selector is presented again for the same set

- **WHEN** a picker retry, Manual re-presentation, or later slice returns to the selector after optional actions completed for the current set
- **THEN** Explore does not repeat those actions and still requires the appropriate fresh explicit route answer

#### Scenario: A new crystallization replaces the proposal set

- **WHEN** a new crystallization replaces the crystallized set
- **THEN** Explore resets optional action state for the new set and runs its sequence after the complete new block set is visible and no slice is active

#### Scenario: Re-crystallization occurs during an active slice

- **WHEN** new blocks are recorded while a slice remains active
- **THEN** Explore follows that slice's authoritative pointer and defers the new set's optional questions until the active slice closes

### Requirement: Optional actions grant no implementation authorization

Explore SHALL present the native implementation route picker only after the backlog answer has been resolved (executed, cancelled, or explicitly skipped) and every authorized backlog action has finished. Optional action replies and accepted skills SHALL NOT authorize production code edits, route intents, route panel entries, or implementation dispatch. Existing implementation routes SHALL require their existing explicit native-picker selection.

#### Scenario: Optional workflow succeeds

- **WHEN** a backlog workflow completes successfully
- **THEN** Explore closes on `publish-stop` or presents the route picker without starting implementation or emitting a route intent

#### Scenario: Both optional actions finish

- **WHEN** the backlog answer is resolved and every authorized backlog action has finished
- **THEN** Explore presents the existing route picker and waits for an explicit valid route selection before printing a hand-off

### Requirement: Hand the originating issue to slice-set publication

When a `sai-explore` conversation started from an existing backlog issue and the crystallized feature is sliced, the backlog action SHALL name that originating issue to the accepted `to-backlog` owner together with the recorded block set and the whole-objective content, so `to-backlog` publishes the slices as the origin's children and rewrites its description instead of creating a replacement parent. Without an originating issue, the action SHALL hand over the whole-objective parent content as before.

#### Scenario: Sliced feature from an existing issue

- **WHEN** the backlog action runs for a sliced crystallized set whose conversation started from an existing backlog issue
- **THEN** Explore names that originating issue to `to-backlog` as the parent of the set publication.

#### Scenario: Sliced feature without an originating issue

- **WHEN** the backlog action runs for a sliced crystallized set with no originating issue
- **THEN** Explore hands over the whole-objective parent content for a new parent as before.

# expert-checkpoint-gate Specification

## Purpose

Gate the crystallized change documents through the expert checkpoint before any backlog publication or route choice, so the published proposal is reviewed or explicitly declined.

## Requirements

### Requirement: Expert checkpoint precedes the shared batch

The route selector SHALL run the expert checkpoint once per crystallized set, after the document emit and before the shared batch, on every route, and its completion SHALL print the stored documents before the backlog question.

#### Scenario: Checkpoint before the shared batch

- **WHEN** a crystallized set's documents have been registered and the route selector runs
- **THEN** the expert checkpoint runs before the shared batch and before the route question is presented

#### Scenario: Another slice or another crystallization

- **WHEN** a later slice of the same crystallization is selected
- **THEN** it reuses the set's completed checkpoint and amendments
- **AND** a replacement crystallization starts its own checkpoint even when the ordered names are unchanged

### Requirement: Checkpoint mode resolution

The checkpoint SHALL reuse a mode already resolved in the conversation, and otherwise SHALL apply a valid `no`, `auto`, or `ask` from `expert.explore`, and SHALL ask the canonical Start question only when the setting answers nothing.

#### Scenario: Conversation mode reused

- **WHEN** a valid `no`, `auto`, or `ask` mode was resolved earlier in the conversation
- **THEN** the checkpoint applies that mode without asking the Start question

#### Scenario: Setting supplies the mode

- **WHEN** no mode was resolved and `expert.explore` holds a valid `no`, `auto`, or `ask` value
- **THEN** the checkpoint applies that value without asking the Start question

#### Scenario: Setting answers nothing

- **WHEN** no mode was resolved and `expert.explore` is absent, invalid, or unreadable
- **THEN** the checkpoint asks the canonical Start question as the first interaction after the document emit, whatever the eventual route

### Requirement: Checkpoint completion gates the shared batch

The shared batch SHALL open only after the checkpoint completes with a completed review or an explicit `no`, and a canceled, dismissed, missing, invalid, or failed answer SHALL NOT count as `no`.

#### Scenario: Review completed

- **WHEN** the expert review completes and every kept amendment is applied
- **THEN** the shared batch opens

#### Scenario: Review explicitly declined

- **WHEN** the user explicitly declines the review or `expert.explore` resolves to `no`
- **THEN** the shared batch opens without an expert pass

#### Scenario: Unusable Start answer

- **WHEN** the Start answer is canceled, dismissed, missing, or unusable
- **THEN** the checkpoint repeats the Start question and the shared batch waits

#### Scenario: Unusable expert report

- **WHEN** the expert report is missing or failed, or is still invalid after the single return of a first invalid report to the same expert
- **THEN** the checkpoint offers retry or explicit decline and the shared batch waits

#### Scenario: Interrupted reconciliation

- **WHEN** the `ask` mode's reconciliation of eligible corrections is interrupted
- **THEN** Explore resumes reconciliation or offers retry or explicit decline
- **AND** the shared batch waits for a completed review with every kept amendment applied, or an explicit decline

#### Scenario: Invalid corrected copy in a valid report

- **WHEN** a corrected copy from a valid report fails document validation
- **THEN** Explore reports and discards that copy without modifying its stored document
- **AND** the copy does not block completion once all other kept amendments are applied

### Requirement: Checkpoint precedes publication and branch preparation

The checkpoint SHALL complete before publication and before branch naming and base preparation, and publication SHALL use the stored documents with every kept amendment applied.

#### Scenario: Publication after a kept amendment

- **WHEN** the checkpoint keeps at least one amendment and the user publishes with `publish-continue` or `publish-stop`
- **THEN** publication uses the amended stored documents, and the published state records the hashes of exactly the documents published, excluding subsequent origin write-back

#### Scenario: Comparing with a previous publication

- **WHEN** a later crystallization reaches the backlog question
- **THEN** the comparison uses the finalized stored documents after that set's checkpoint
- **AND** the same ordered set with identical documents or origin-only differences does not require republication

#### Scenario: Preparing a branch after a kept amendment

- **WHEN** the user selects Direct Build after the checkpoint kept an amendment
- **THEN** branch naming and base preparation use the finalized stored document after the backlog disposition is resolved

### Requirement: Direct Build batch excludes the expert question

The Direct Build batch SHALL ask branch, PR/MR publication, base, and auto-continue only, and SHALL NOT ask an expert checkpoint question.

#### Scenario: Direct Build batch presented

- **WHEN** the Direct build route opens its batch after the checkpoint completed
- **THEN** the batch asks branch, PR/MR publication, base, and auto-continue, and no expert question

### Requirement: Plan and Parar pass the checkpoint

`Plan` and `Parar` SHALL pass through the expert checkpoint before the route question.

#### Scenario: Plan selected

- **WHEN** the user selects `Plan`
- **THEN** the Plan hand-off prints only after the checkpoint completed, and no route is disclosed before it

#### Scenario: Parar selected

- **WHEN** the user selects `Parar`
- **THEN** the leave selector opens only after the checkpoint completed

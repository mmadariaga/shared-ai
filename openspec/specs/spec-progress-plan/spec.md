# Spec Progress Plan Specification

## Purpose

Define the canonical spec progress plan: its three ordered steps, their one-to-one correspondence with the spec-proposal phase sequence, and the exclusion of the specs-approval step.

## Requirements

### Requirement: spec-plan-steps-match-phase-sequence

The spec plan steps SHALL correspond one-to-one to the spec-proposal phase sequence: `spec-intake` covers the intake of the change request and change resolution, with no OpenSpec prerequisite check; `research` covers the worker's structured research of the change request, including codebase context, relevant internal documentation, applicable design patterns, and any required external dependency investigation, and closes at the existing approximately 80% research-confidence threshold defined by `spec-research-consumption` for every resolved request, with or without a Ready to Propose handoff; `proposal` covers writing `proposal.md`; `specs` covers writing the change's `specs/**/*.md` together with any permitted glossary update under `docs/glossary/` and any consistency-driven re-edit of `proposal.md` made while writing the specs; `validation` covers the pre-completion artifact verification, self-consistency and source-grounding checks, and decision-summary derivation; `review` covers the worker-owned automated artifact review defined by `planning-artifact-review-loop`. The plan SHALL NOT include a `specs-approval` step: the specs approval gate belongs to the design phase.

Every step label SHALL be imperative (an instruction naming the act, e.g. `Write proposal.md`), not nominal. The research step SHALL remain in the static plan for every resolved spec request and SHALL be completed after the startup handshake and before proposal writing.

#### Scenario: no approval step in the spec plan

- **WHEN** the spec plan is inspected
- **THEN** it SHALL contain exactly the six declared steps and SHALL NOT contain a `specs-approval` step

#### Scenario: structured research step covers the research phase

- **WHEN** the spec worker completes the structured research required to understand the change request
- **THEN** that act SHALL be reported under `research`
- **AND** it SHALL occur after `spec-intake` and before `proposal`

#### Scenario: validation step covers the completion phase

- **WHEN** the spec worker completes artifact verification, the self-consistency and source-grounding checks, and decision-summary derivation
- **THEN** those acts SHALL be reported under `validation`

#### Scenario: consistency re-edit of the proposal belongs to the specs step

- **WHEN** writing `specs/**` forces a consistency correction to `proposal.md` in the same act
- **THEN** that write SHALL be reported in the `specs` batch's `changed_files`
- **AND** it SHALL NOT re-open, re-report, or revert the already-marked `proposal` step

#### Scenario: labels are imperative

- **WHEN** the declared labels are read
- **THEN** each SHALL be phrased as an imperative act rather than a noun phrase

### Requirement: spec-phase-declares-progress-plan

The spec phase SHALL declare the existing six ordered progress steps and the worker contract SHALL enumerate the same ids and labels. The plan SHALL be fully known at dispatch and immutable for the invocation. A worker dispatch SHALL pass only `arguments_value`; the plan SHALL remain coordinator state.

    spec-intake: "Resolve change"
    research: "Research the change request"
    proposal: "Write proposal.md"
    specs: "Write specs/**"
    validation: "Validate artifacts and derive the decision summary"
    review: "Review artifacts"

The indented block above is illustrative of the ids and labels only; it is not the rendering the instruction files use. The declaration as written in `sai/commands/spec/coordinator.md` and in the spec-proposal worker contract (`sai/commands/spec/worker.md`) SHALL use those files' existing list rendering, and the two rendered lists SHALL compare equal by ordered id/label content after per-line indentation normalization — not by comparing either file with this delta's block. The worker contract SHALL enumerate the same step ids with the same labels in the same order. The phase SHALL NOT omit, reorder, or rename these steps, and SHALL NOT add steps. The plan SHALL be fully known at dispatch and immutable for the invocation, per `progress-plan-declaration`.

#### Scenario: spec plan is declared

- **WHEN** `/sai-1-spec` starts in Claude Code or opencode through the routed coordinator
- **THEN** the spec phase SHALL declare the six canonical progress steps in order and SHALL render them as a live task list before the first worker result, per the neutral policy `sai/policies/todo-structure.md`
- **AND** the first step SHALL be labeled `Resolve change`

#### Scenario: spec worker contract mirrors the ids

- **WHEN** the spec-proposal worker contract is read
- **THEN** it SHALL enumerate exactly `spec-intake`, `research`, `proposal`, `specs`, `validation`, and `review`, in that order, with the same labels the phase declares
- **AND** its declaration block SHALL compare equal to the coordinator file's declaration block by ordered id/label content after per-line indentation normalization, both rendered in those files' existing list form

#### Scenario: envelope stays closed

- **WHEN** the spec phase dispatches its worker with a declared plan
- **THEN** the dispatch SHALL pass only `arguments_value`, and SHALL NOT carry the plan

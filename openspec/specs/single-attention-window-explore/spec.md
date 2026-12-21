# single-attention-window-explore Specification

## Purpose

TBD - created by archiving change centralize-explore-question-batches. Update Purpose after archive.

## Requirements

### Requirement: Non-Direct-build routes omit the Direct Build batch

When the route answer is `Plan` or `Parar`, or the backlog answer is `publish-stop`, `/sai-explore` MUST NOT present the Direct Build batch; `publish-stop` publishes and closes without starting a route or asking branch or base questions.

#### Scenario: Plan route omits the Direct Build batch

- **WHEN** the user answers the shared batch with route `Plan`
- **THEN** `/sai-explore` does not present the Direct Build batch and follows the Plan hand-off

#### Scenario: publish-stop closes without route questions

- **WHEN** the user answers the shared batch with backlog `publish-stop`
- **THEN** `/sai-explore` publishes and closes without starting a route or asking branch or base questions

### Requirement: Non-normal-path interactions and the expert checkpoint remain unchanged

The expert checkpoint SHALL still run before the shared batch, and its Start question SHALL still run when its setting is missing. Non-auto-approved publication approval, branch-name conflicts, occupied branches, ambiguous answers, and publication or branch-creation failures MAY still ask for attention outside the two batches. The settings `publication.autoApprove` and `pr.publishAfterRun` MUST keep their existing effect.

#### Scenario: Expert checkpoint precedes the shared batch

- **WHEN** a crystallized set reaches route selection
- **THEN** the expert checkpoint runs before the shared batch

#### Scenario: Non-auto-approved publication approval is still asked

- **WHEN** backlog publication requires approval and `publication.autoApprove` does not answer it
- **THEN** `/sai-explore` asks for publication approval outside the two batches

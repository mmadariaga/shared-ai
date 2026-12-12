# question-batches Specification

## Purpose

Ask the post-crystallization questions in at most two native batches, with shared questions first and route-specific questions only after the route is known.

## Requirements

### Requirement: The normal flow asks at most two configuration batches

After the crystallized documents are displayed and a pending slice exists, `/sai-explore` SHALL ask its normal configuration questions in at most two native batches under `sai/policies/question-rounds.md`: one shared batch carrying the backlog, assignment, and route questions, and one Direct Build batch carrying the branch, expert checkpoint, PR/MR publication, base, and Direct Build continuation questions. The publication approval, the leave selector, and the route-only retry after `Stay` SHALL remain separate interactions and SHALL not count as configuration batches.

#### Scenario: A Direct build run asks the two batches

- **WHEN** the user answers `Direct build` in the shared batch
- **THEN** Explore asks the Direct Build batch after the backlog disposition and branch preparation, and asks no third configuration batch

#### Scenario: The Plan route opens no batch

- **WHEN** the user answers `Plan` in the shared batch
- **THEN** no Direct Build batch is presented and no route-specific question is asked

### Requirement: Shared questions come before route-specific questions

The shared batch SHALL ask the questions that apply to every route — backlog disposition, assignment, and route choice — before the route is known. The branch, expert checkpoint, publication, base, and continuation questions SHALL join only the Direct Build batch, after the route answer resolves to `Direct build`. The backlog disposition SHALL be resolved before the route answer takes effect, and `Publish and stop` SHALL take precedence over the route and assignment answers.

#### Scenario: Route-specific questions wait for the answer

- **WHEN** the shared batch returns a valid `Direct build` answer
- **THEN** the branch, expert, publication, base, and continuation questions are presented only in the Direct Build batch

#### Scenario: Publish and stop overrides the route

- **WHEN** the backlog answer is `Publish and stop`
- **THEN** the invocation publishes and then closes, and the route and assignment answers are not applicable

### Requirement: A batch collects every answer before acting

A batch SHALL collect every answer before executing any action, and each answer SHALL authorize only its own action. A missing, cancelled, or ambiguous answer SHALL leave its action pending; a no-op answer recorded from the surrounding context SHALL resolve its question and authorize only its no-op. A picker retry or a later slice SHALL neither repeat a completed action nor re-ask an answered question of the current set.

#### Scenario: Batch actions run after all answers arrive

- **WHEN** a batch carries several applicable questions and returns valid answers
- **THEN** Explore executes the authorized actions only after the last answer arrives, and each action is limited to its own answer

#### Scenario: A retry does not replay the batch

- **WHEN** the route picker is presented again for the same crystallized set after the shared batch completed
- **THEN** only the route question is asked and no completed action runs again

### Requirement: Route-specific questions are conditional

A route-specific question SHALL join the Direct Build batch only when its condition can still hold: the branch question with a pending inventory, the expert checkpoint when the setting leaves it open, the publication question when no recorded answer or setting resolves it, the base question while a branch can still be created, and the continuation question when more than one slice is pending and it was not asked for the set. An answer SHALL take effect only when its condition still holds, and otherwise SHALL be recorded as not applicable and authorize nothing.

#### Scenario: The base question joins only with a pending branch

- **WHEN** the Direct Build batch is presented with no branch pending
- **THEN** the batch carries no base question and no branch is created

#### Scenario: The continuation question is asked once per set

- **WHEN** a Direct Build batch is presented for a set that already answered the continuation question
- **THEN** the question does not join the batch again

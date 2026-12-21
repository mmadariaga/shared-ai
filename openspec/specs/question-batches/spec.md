# question-batches Specification

## Purpose

Ask the post-crystallization questions in at most two native batches, with shared questions first and route-specific questions only after the route is known.

## Requirements

### Requirement: The normal flow asks at most two configuration batches

After document display and the expert checkpoint, `/sai-explore` SHALL resolve the backlog question before asking the route question in a separate picker. `publish-stop` SHALL omit the route picker. Explore SHALL ask no Direct Build batch. After `Parar` then `Stay`, only the route question SHALL repeat.

#### Scenario: A Direct build run asks the two batches

- **WHEN** the user answers `Direct build` in the appropriate picker
- **THEN** Explore prints the `/sai-direct-build` hand-off and asks no further configuration batch

#### Scenario: The Plan route opens no batch

- **WHEN** the user answers `Plan` in the appropriate picker
- **THEN** no Direct Build batch is presented and no route-specific question is asked

### Requirement: Shared questions come before route-specific questions

Explore SHALL complete any approved backlog publication and origin transport before route selection. Neither implementation route SHALL ask any further question in Explore.

#### Scenario: Route-specific questions wait for the answer

- **WHEN** the route picker returns a valid `Direct build` answer
- **THEN** Explore prints the `/sai-direct-build` hand-off and asks no branch, expert, publication, base, or continuation question

#### Scenario: Publish and stop overrides the route

- **WHEN** the backlog answer is `Publish and stop`
- **THEN** the invocation publishes and then closes, and the route question is never shown

### Requirement: A batch collects every answer before acting

A batch SHALL collect every answer before executing any action, and each answer SHALL authorize only its own action. A missing, cancelled, or ambiguous answer SHALL leave its action pending; a no-op answer recorded from the surrounding context SHALL resolve its question and authorize only its no-op. A picker retry or a later slice SHALL neither repeat a completed action nor re-ask an answered question of the current set.

#### Scenario: Batch actions run after all answers arrive

- **WHEN** a batch carries several applicable questions and returns valid answers
- **THEN** Explore executes the authorized actions only after the last answer arrives, and each action is limited to its own answer

#### Scenario: A retry does not replay the batch

- **WHEN** the route picker is presented again for the same crystallized set after the shared batch completed
- **THEN** only the route question is asked and no completed action runs again

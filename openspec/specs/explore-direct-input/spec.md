# explore-direct-input Specification

## Purpose
TBD - created by archiving change explore-direct-input-maturation. Update Purpose after archive.

## Requirements

### Requirement: Direct-looking request classification

The `sai-explore` instruction SHALL treat an input phrased as a direct implementation command as the initial content of a candidate idea and SHALL NOT treat imperative wording as authorization to implement, dispatch, or leave Explore.

#### Scenario: Imperative opening treated as idea

- **WHEN** the user input opens with imperative implementation wording such as Implement, Fix, Add, or Apply
- **THEN** Explore records it as idea content and continues maturation instead of dispatching implementation

### Requirement: Maturation gate preservation

The `sai-explore` flow SHALL require `Explore change`, `Review edge cases`, `Implementation details`, and `Crystallize` including final route selection for direct-looking requests, and SHALL NOT provide a skip path based on imperative wording. A stage MAY be skipped only through a `goto` whose preconditions hold because every earlier section is already agreed in an explicit source, such as an issue seeded by the issue intake after the user answered `work`, or a list the user confirmed earlier in the conversation; such a path still ends with final route selection. The stage order SHALL be enforced by `explore-idea@1` and the `goto` preconditions by `sai/commands/explore/steps/common.md` § Sections and `goto`; the direct-looking request rule SHALL NOT restate them.

#### Scenario: Mandatory gates for direct requests

- **WHEN** a direct-looking request has supplied detailed objectives and constraints
- **THEN** Explore still requires edge-case review, implementation details, and crystallization before route selection

#### Scenario: Imperative wording never takes the shortcut

- **WHEN** a direct-looking request whose sections are not agreed in an explicit source asks to implement at once
- **THEN** no stage is skipped and no forward `goto` past an open section is accepted

### Requirement: Context preservation without redundant discovery

The `sai-explore` flow SHALL preserve stated objectives, constraints, and acceptance criteria from a direct-looking request as the idea starting content and SHALL ask only the unresolved substantive questions.

#### Scenario: Detailed request confirmation

- **WHEN** a direct-looking request already supplies objectives, constraints, and acceptance criteria
- **THEN** Explore confirms concisely and asks only unresolved substantive questions without re-running full discovery

### Requirement: Read-only handoff boundary

The `sai-explore` flow SHALL perform no handoff to `/sai-build`, no advice to exit Explore, and no implementation dispatch before the crystallization-close route selector based only on imperative wording. The direct-looking request rule SHALL state this as "never as authorization to implement, dispatch, or leave Explore"; rule 1 of `sai/commands/explore/instructions.md` and `steps/route-selector.md` SHALL remain the sources of the write and route boundaries.

#### Scenario: No early handoff from imperative wording

- **WHEN** the idea content uses imperative implementation phrasing without reaching the crystallization-close selector
- **THEN** Explore performs no implementation dispatch and offers no early exit or handoff

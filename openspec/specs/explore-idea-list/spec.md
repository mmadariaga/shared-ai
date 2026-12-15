# explore-idea-list Specification

## Purpose

TBD - seeded from delta spec `explore-idea-list` in change `explore-idea-progress-plan`.

## Requirements

### Requirement: idea-list-scope-and-state

`sai-explore` SHALL NOT maintain an idea progress list or any idea-list panel entry. The exploration SHALL hold its progress in the `explore-idea@1` and `explore-slice@1` machines and in the conversation. The session SHALL NOT write a list to any file, artifact, change directory, or configuration, and SHALL NOT derive one from repository state.

#### Scenario: fresh chat holds the list in the session
- **WHEN** a fresh `sai-explore` chat begins
- **THEN** no idea progress list is created and the stage is tracked in the machine and the conversation

#### Scenario: the session never persists the list
- **WHEN** the explore session advances, records a slice, or closes
- **THEN** the session creates, modifies, or deletes no list file, artifact, change directory, or configuration

#### Scenario: list is never derived from repository state
- **WHEN** the exploration reports its stage or slices
- **THEN** its content comes only from in-session evidence and never from `openspec list --json`, disk enumeration, or artifact reads

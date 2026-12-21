# placeholder-branch-naming Specification

## Purpose

TBD - created by archiving change centralize-explore-question-batches. Update Purpose after archive.

## Requirements

### Requirement: `new-change-branch` provides a display-only `preview` operation

The `new-change-branch` tool SHALL provide a display-only `preview` operation that formats the branch name for a pending literal identifier `<id>`, a known identifier preserved exactly, or an omitted identifier whose separator is omitted, without Git validation or branch-existence lookup. Normalization and formatting SHALL stay in the `new-change-branch` skill, and `/sai-explore` SHALL NOT duplicate them.

#### Scenario: Preview formats a pending placeholder without Git lookup

- **WHEN** `preview` receives the type, name, and the literal identifier `<id>`
- **THEN** it returns the formatted branch name with `<id>` and performs no Git validation or branch-existence lookup

#### Scenario: Preview preserves a known identifier and omits an absent one

- **WHEN** `preview` receives a known identifier or no identifier
- **THEN** it preserves the known identifier exactly or omits the identifier and its separator

### Requirement: `name` and `create` reject the `<id>` placeholder

`name` and `create` MUST reject the literal `<id>` placeholder before any Git action, and `<id>` MUST never become a stored branch name. Real PR/MR creation SHALL keep using the current Git branch.

#### Scenario: Real operations reject the placeholder before any Git action

- **WHEN** `name` or `create` receives an identifier or name containing the literal `<id>`
- **THEN** the operation fails before any Git action and creates no branch

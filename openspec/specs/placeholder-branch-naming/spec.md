# placeholder-branch-naming Specification

## Purpose

TBD - created by archiving change centralize-explore-question-batches. Update Purpose after archive.

## Requirements

### Requirement: Display-only `<id>` placeholder in branch names before publication

While backlog publication will create the issue number, displayed branch names in the Direct Build batch SHALL use the display-only `<id>` placeholder. After publication the real issue number MUST replace the placeholder before the branch is created, without asking the user again. When the issue number is already known or there is no identifier, the batch SHALL show the final branch name.

#### Scenario: Placeholder is shown while the issue number is pending

- **WHEN** the issue number will come from publishing the backlog and the Direct Build batch shows the branch name
- **THEN** the displayed branch name uses the `<id>` placeholder

#### Scenario: The real issue number replaces the placeholder after publication

- **WHEN** backlog publication supplies the issue number
- **THEN** the real number replaces `<id>` before branch creation without another question

#### Scenario: Known and absent identifiers show the final name

- **WHEN** the branch carries a known linked issue identifier or no identifier
- **THEN** the Direct Build batch shows the final branch spelling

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

### Requirement: Branch-name display in the publication question

The publication question SHALL name the current branch when the branch answer is `No` or `none`, omitting the base question and all new-name operations. Otherwise it SHALL pass the display name from `preview` as one quoted `--pending-branch` argument to `to-pr.js target`. Only `yes` or `no` SHALL be stored for PR/MR publication.

#### Scenario: No or none targets the current branch

- **WHEN** the branch answer is `No` or `none`
- **THEN** the publication question uses the current branch without `--pending-branch` and omits the base and new-name operations

#### Scenario: A pending branch passes the quoted preview to the target lookup

- **WHEN** a branch is pending in the Direct Build batch
- **THEN** `to-pr.js target` receives the preview display name as one quoted `--pending-branch` argument

### Requirement: Real branch name is resolved after publication with the actual identity

Once the backlog disposition is settled, `/sai-explore` SHALL use `new-change-branch` `name` with the actual identity (created issue, linked issue, principal, or slice) at each applicable branch step without re-asking. If publication approval is cancelled, `/sai-explore` SHALL continue with the surviving linked identity or no identifier while retaining the existing failure recovery.

#### Scenario: Real branch name resolves after publication

- **WHEN** publication completes with the created issue number
- **THEN** `new-change-branch` `name` resolves the real branch name before branch creation without re-asking

#### Scenario: Cancelled approval continues with the surviving identity

- **WHEN** the user cancels publication approval
- **THEN** `/sai-explore` continues with the surviving linked identity or no identifier

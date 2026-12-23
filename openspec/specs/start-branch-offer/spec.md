# start-branch-offer Specification

## Purpose

TBD - created by archiving change batch-start-questions. Update Purpose after archive.

## Requirements

### Requirement: The branch question covers every input form

For a new change, the Start round SHALL ask the branch question for each of the three input forms: a URL, a pasted change document, and a change document file.

#### Scenario: Document input is offered a branch
- **WHEN** a new change starts from a pasted change document or a change document file
- **THEN** the round includes the branch question

### Requirement: The branch question is omitted in the excluded cases

The branch question SHALL be omitted when the change folder `openspec/changes/{name}/` already exists, when `/sai-plan` receives only a change name, when HEAD is detached, when the current branch already is the proposed one, or when the branch cannot be prepared.

#### Scenario: Existing change folder
- **WHEN** the change folder `openspec/changes/{name}/` already exists
- **THEN** the round omits the branch question

#### Scenario: Branch cannot be prepared
- **WHEN** the proposed branch name is already taken by another branch
- **THEN** the round omits the branch question, the run reports the cause in one line, and the run continues

### Requirement: Base and type apply only to a yes branch answer

The branch offer SHALL include the base question and, when the type cannot be derived, the type question in the same round without waiting for `yes`. Only `yes` makes those answers applicable. A `yes` answer with a missing or cancelled required base or type SHALL create no branch, and the run SHALL continue on the current branch.

#### Scenario: Missing base after a yes answer
- **WHEN** the user answers `yes` to the branch question and leaves the base unanswered
- **THEN** the run creates no branch and continues on the current branch

### Requirement: The name and base are checked before the branch is created

Before creating the branch, the run SHALL check the branch name and the chosen base. A rejected check SHALL re-ask only the affected question.

#### Scenario: Type whose branch name is taken
- **WHEN** the chosen type produces a branch name that is already taken
- **THEN** the run re-asks only the type question

### Requirement: The publication question names both possible sources

When the round carries the branch question, the publication question SHALL name the branch that is about to be created and the current branch. The publication authorization SHALL bind to the branch active after the branch answer is applied.

#### Scenario: Publication question with a branch question
- **WHEN** the round carries the branch question
- **THEN** the publication question names both the new branch and the current branch

### Requirement: The assignment question is limited to the URL form

The assignment question SHALL be asked only for the URL form, and SHALL be omitted when the user is already the sole assignee.

#### Scenario: Document input has no assignment question
- **WHEN** a new change starts from a pasted change document or a change document file
- **THEN** the round omits the assignment question

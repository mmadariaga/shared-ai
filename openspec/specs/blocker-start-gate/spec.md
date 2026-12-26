# blocker-start-gate Specification

## Purpose

TBD - created by archiving change gate-starts-on-external-blockers. Update Purpose after archive.

## Requirements

### Requirement: Start gate runs before the start round

When a `/sai-plan` run or a `/sai-direct-build` run holds a document with a `Blocked by:` line that names issues, the start SHALL read the state of each blocker before it creates a branch, writes a repository file, or dispatches an agent, and before the start round. A document without a `Blocked by:` line, or with `Blocked by: None`, SHALL read nothing.

#### Scenario: Document without blockers reads nothing

- **WHEN** a document with no `Blocked by:` line starts
- **THEN** the start reads no blocker state and proceeds as before

#### Scenario: Gate runs before the round

- **WHEN** a document with a `Blocked by:` issue starts on an attended run
- **THEN** the blocker state is read before the start round asks any question

### Requirement: Undelivered blocker asks once on an attended start

When at least one blocker is not delivered (`open`, `closed-undelivered`, or `unknown`), an attended start SHALL ask one question that names the change and lists every undelivered blocker with its state and reason. The options SHALL be `Continue` and `Stop`. A `Continue` answer SHALL NOT be stored, so the next start asks again.

#### Scenario: Continue answer starts the change

- **WHEN** the user answers `Continue` to the gate question
- **THEN** the start proceeds to the start round and the answer is not stored

#### Scenario: Stop answer creates nothing

- **WHEN** the user answers `Stop`, dismisses the question, or the question cannot be presented
- **THEN** the start ends before any branch, repository file, or agent is created

### Requirement: Delivered blocker raises no question

A blocker in state `closed` SHALL raise no question, whether or not its code is in the current branch.

#### Scenario: Only delivered blockers

- **WHEN** every blocker of the document is `closed`
- **THEN** the start asks nothing and proceeds

### Requirement: Unattended start stops on an undelivered blocker

With `--unattended`, a start that finds an undelivered blocker SHALL ask nothing, SHALL stop, and SHALL report each undelivered blocker with its state in its final message. The stop SHALL create no branch, repository file, or agent.

#### Scenario: Unattended stop

- **WHEN** `/sai-direct-build --unattended` starts a document with an open blocker
- **THEN** the run stops, creates nothing, and reports the open blocker with its state

### Requirement: Failed blocker read stops the start

A `change-document.js blockers` call that exits non-zero or prints `ok: false` SHALL stop the start, report its message, and create nothing.

#### Scenario: Blocker tool failure

- **WHEN** the blockers call prints `ok: false`
- **THEN** the start stops with the tool's message and creates nothing

### Requirement: Resumed and later commands read no blocker

A `/sai-plan` run resumed by change name, `/sai-build`, and `/sai-backfill` SHALL read no blocker state.

#### Scenario: Resume by change name

- **WHEN** `/sai-plan` resumes an existing change by its name
- **THEN** no blocker state is read and the gate does not run

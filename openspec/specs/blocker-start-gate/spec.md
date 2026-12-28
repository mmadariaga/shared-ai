# blocker-start-gate Specification

## Purpose

TBD - created by archiving change gate-starts-on-external-blockers. Update Purpose after archive.

## Requirements

### Requirement: Start gate runs before the start round

When a `/sai-plan` run or a `/sai-direct-build` run holds a document with a `Depends on:` or `Blocked by:` line that names one or more values, the start SHALL read the state of each value before it creates a branch, writes a repository file, or dispatches an agent, and before the start round. A document whose `Depends on:` and `Blocked by:` lines name no value, or read `None`, SHALL read nothing.

#### Scenario: Document without blockers reads nothing

- **WHEN** a document with no `Depends on:` or `Blocked by:` value starts
- **THEN** the start reads no blocker state and proceeds as before

#### Scenario: Gate runs before the round

- **WHEN** a document with a `Depends on:` or `Blocked by:` value starts on an attended run
- **THEN** the state of each value is read before the start round asks any question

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

### Requirement: Dependency name resolves through the archive and the marker

A change name in `Depends on:` or `Blocked by:` SHALL be looked up first in `openspec/changes/archive/`, where a folder matches the name only as `<date>-<name>`; a matching archived change counts as delivered. A name the archive does not hold SHALL be looked up on the issue that the backlog marker of the document's `Backlog origin:` records for it, read through that origin's provider (GitHub, GitLab, or Azure DevOps); a name with no recorded issue SHALL count as unknown.

#### Scenario: Archived name counts as delivered

- **WHEN** a `Depends on:` name matches a folder `<date>-<name>` under `openspec/changes/archive/`
- **THEN** the start treats that prerequisite as delivered and raises no question for it

#### Scenario: Name with no archive and no issue is unknown

- **WHEN** a `Blocked by:` name matches no archived folder and has no issue recorded by the marker
- **THEN** the start reports that prerequisite as unknown

#### Scenario: Name resolves on a GitLab issue

- **WHEN** a `Depends on:` name matches no archived folder and the marker of the document's GitLab `Backlog origin:` records a closed issue for it
- **THEN** the start treats that prerequisite as delivered

### Requirement: A URL prerequisite is read on its issue

A canonical issue URL in `Depends on:` or `Blocked by:` SHALL be read on its issue, and its state SHALL come from that issue. A URL SHALL NOT consult the archive, so an archived change whose issue is open counts as pending.

#### Scenario: Open issue named by URL counts as pending

- **WHEN** a `Depends on:` URL names an issue that is open
- **THEN** the start reports that prerequisite as pending and it raises the gate question

### Requirement: A prerequisite listed in both keys is reported once

A prerequisite that appears in both `Depends on:` and `Blocked by:` SHALL be reported once by the start gate. Two forms of one issue URL, or a change name and the URL of the issue the marker records for it, SHALL count as one prerequisite.

#### Scenario: Shared prerequisite reported once

- **WHEN** the same prerequisite is listed in `Depends on:` and in `Blocked by:`
- **THEN** the start gate lists it once in the question or the unattended stop report

#### Scenario: Name and issue URL of one prerequisite

- **WHEN** `Depends on:` holds a change name and `Blocked by:` holds the URL of the issue the marker records for that name
- **THEN** the start gate lists that prerequisite once

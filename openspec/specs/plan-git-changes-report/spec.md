# plan-git-changes-report Specification

## Purpose

TBD - created by archiving change bound-worker-report-output. Update Purpose after archive.

## Requirements

### Requirement: Scope takes changed files from a validated report
`plan-git.js scope` SHALL accept `--changes-report <report>` with `--report-command <command>` as the source of the changed-files claim. It SHALL validate the report with the named command and SHALL read the terminal `changed_files` from the report.

#### Scenario: Scope reads changed files from a report
- **WHEN** `scope` runs with `--changes-report` and `--report-command` naming a valid terminal report that carries `changed_files`
- **THEN** the claim is the `changed_files` of that report

#### Scenario: Missing command refuses the report
- **WHEN** `scope` runs with `--changes-report` and no `--report-command`
- **THEN** the tool exits with an error

### Requirement: Invalid or missing report is never an empty claim
`scope` SHALL fail when the named report is missing, invalid, or of another command, and SHALL NOT treat such a report as an empty list.

#### Scenario: Invalid report fails
- **WHEN** the named report fails validation for the given command
- **THEN** `scope` exits with an error and reports no changed files

### Requirement: Explicit empty list is an empty claim
`scope` SHALL treat an explicit empty `changed_files` list of a valid report as a claim that the worker changed nothing.

#### Scenario: Empty changed_files list
- **WHEN** a valid terminal report carries an empty `changed_files` list
- **THEN** `scope` treats the claim as empty and reports no out-of-scope change for it

### Requirement: Existing claim sources keep working
`scope` SHALL keep accepting `--changes-file` and `--changed-file` as claim sources alongside `--changes-report`.

#### Scenario: Changed-file flag still accepted
- **WHEN** `scope` runs with `--changed-file` and no `--changes-report`
- **THEN** the claim is the named path as before

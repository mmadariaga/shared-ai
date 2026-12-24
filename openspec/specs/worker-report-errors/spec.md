# worker-report-errors Specification

## Purpose
TBD - created by archiving change tool-source-reading-rule. Update Purpose after archive.

## Requirements

### Requirement: Validator errors state the expected form

When the worker report validator rejects a report, each error SHALL state what the report must contain: an unknown field SHALL name the fields admitted at that place, a missing field SHALL state its expected type, and a missing or unknown `--command` SHALL name the valid values. The reports the validator accepts or rejects, its schema, and its exit codes SHALL NOT change.

#### Scenario: Unknown field names the admitted fields

- **WHEN** a terminal report carries a field that its command does not admit
- **THEN** the error names the fields that the command admits for a terminal report of that status

#### Scenario: Unknown field inside a list item

- **WHEN** an item of a list field carries an unknown field
- **THEN** the error names the fields that the item admits

#### Scenario: Missing field states its type

- **WHEN** a required field of a report is missing
- **THEN** the error states the expected type of that field

#### Scenario: Unknown command names the valid values

- **WHEN** `--command` is missing or names no known command
- **THEN** the error names the valid command values

### Requirement: Help and errors read one field table

The validator's `--help` and its errors SHALL read the same field tables, so that a base field of a report carries the same name and type in both.

#### Scenario: Base field type in help and error

- **WHEN** an error reports a missing base field and `--help` describes the same field
- **THEN** both state the same type for that field

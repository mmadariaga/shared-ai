# proof-verdict-summary Specification

## Purpose

TBD - created by archiving change bounded-red-evidence. Update Purpose after archive.

## Requirements

### Requirement: verify prints a compact answer

`plan-proof.js verify` SHALL print the overall result, the proof directory, the approval, the key, the project root, the stages and roles, the number of passed checks, the failed checks with their status and reason, the report verdict when a report is verified, and the path of the full verdict. The full list of required checks SHALL stay in the detail file.

#### Scenario: every check passes

- **WHEN** every selected check and the report cross-check pass
- **THEN** the answer keeps the overall result and the report verdict visible, lists no failed checks, and gives the count of passed checks

#### Scenario: a check fails

- **WHEN** a selected check does not pass
- **THEN** the answer lists that check with its status and reason

### Requirement: The full verdict is written to the proof directory

`verify` SHALL write the full verdict to `verification.json` in the proof directory with owner-only permissions, and the compact answer SHALL give its path.

#### Scenario: the detail path

- **WHEN** `verify` completes
- **THEN** the compact answer names `verification.json` in the proof directory, and that file holds the complete verdict

### Requirement: verify shows the bounded causes of a failed report

For a `mismatch` or `invalid` report whose full verdict holds errors, the compact answer SHALL copy them into `report.errors`, at most 10 causes of at most 240 characters each. A cut cause SHALL end in `...`, and `report.errors_omitted` SHALL give the number of omitted causes only when causes are omitted. The full list and text SHALL stay in the detail file. Every other report SHALL add neither field.

#### Scenario: a mismatch report shows its causes

- **WHEN** `verify` reads a report whose verdict is `mismatch`
- **THEN** the compact answer shows every cause in `report.errors`, each within 240 characters, and the detail file keeps the full list and text

#### Scenario: an invalid report with more than ten causes is bounded

- **WHEN** `verify` reads an `invalid` report with more than 10 causes
- **THEN** the compact answer shows the first 10 causes and an `errors_omitted` count of the rest

#### Scenario: a report without an error list keeps the compact answer

- **WHEN** `verify` reads an `ok`, `not-completed` or `delivery-failed` report, an `invalid` report that is not valid UTF-8, or no report
- **THEN** the compact answer keeps the detail the report has and carries no `report.errors`

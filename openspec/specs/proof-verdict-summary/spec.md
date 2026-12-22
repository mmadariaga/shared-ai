# proof-verdict-summary Specification

## Purpose

TBD - created by archiving change bounded-red-evidence. Update Purpose after archive.

## Requirements

### Requirement: verify prints a compact answer

`plan-proof.js verify` SHALL print the overall result, the proof directory, the approval, the key, the project root, the stages and roles, the number of passed checks, the failed checks with their status and reason, the report verdict when a report is verified, and the path of the full verdict. The full list of required checks and report errors SHALL stay in the detail file.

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

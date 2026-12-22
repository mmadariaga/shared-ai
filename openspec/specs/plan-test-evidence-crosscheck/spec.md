# plan-test-evidence-crosscheck Specification

## Purpose

TBD - created by archiving change bounded-red-evidence. Update Purpose after archive.

## Requirements

### Requirement: verify cross-checks the evidence of each plan test

When a closed worker report is verified, `plan-proof.js verify` SHALL check each entry of the report's `plan_tests`. Each step command SHALL match an approved, selected check with an accepted result: `mechanical` success for a guards-only step, `domain` assertion failure otherwise. The test name SHALL appear as a whole word in the authenticated output of that check, outside the declared path. The coordinator SHALL confirm the outcome for each named test; the check's exit status alone is insufficient.

#### Scenario: a regression guard shares a command with a failing test

- **WHEN** a single step runs both tests under an accepted assertion-failure check
- **THEN** the coordinator confirms the guard passed and the other test failed by assertion using the same check's output

#### Scenario: a plan test has no accepted evidence

- **WHEN** a plan test runs under a step command that matches no approved check of its expected outcome
- **THEN** the verdict of the report is a mismatch that names the test and the missing check

#### Scenario: a name inside a longer test name

- **WHEN** the only line naming a plan test also names a longer plan test name
- **THEN** that line is not evidence for the shorter test, and the verdict names the test as not unambiguously named

### Requirement: Each match is labeled with its declared path

For each plan test that has evidence, the verdict SHALL list `plan_test_evidence` entries that label each match with the declared test path, the test name, the check, the outcome, and the matching lines.

#### Scenario: a test with one match

- **WHEN** a plan test is named unambiguously in its check's output
- **THEN** `plan_test_evidence` holds one labeled entry for that test with its declared path and matching line

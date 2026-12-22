# chained-test-run-warning Specification

## Purpose

TBD - created by archiving change bounded-red-evidence. Update Purpose after archive.

## Requirements

### Requirement: approve warns about an assertion-failure check that chains test runs

When an approved check expects an assertion failure and its shell script, including a script inside `bash -c`, chains two or more test runs with `&&`, `approve` SHALL return a warning that names the check and the number of chained test runs. `approve` SHALL NOT reject the plan for this reason. A `cd` segment SHALL NOT count as a test run.

#### Scenario: two chained test runs

- **WHEN** an assertion-failure check chains two test runs with `&&`
- **THEN** `approve` accepts the plan and returns a warning for that check

#### Scenario: a directory change before one test run

- **WHEN** an assertion-failure check is `cd dir && <one test run>`
- **THEN** `approve` returns no warning for that check

### Requirement: The plan RED instructions forbid chained test runs

The plan RED instructions SHALL state that test runs SHALL NOT be chained with `&&` in one command, because the first expected failure stops the chain, and SHALL allow a `cd dir &&` prefix.

#### Scenario: a step with several tests

- **WHEN** a plan RED assigns several tests to steps
- **THEN** each test run has its own command, and no command chains two test runs with `&&`

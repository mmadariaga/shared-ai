# plan-proof-build Specification

## Purpose

TBD - created by archiving change plan-brief-and-proof-inputs. Update Purpose after archive.

## Requirements

### Requirement: plan-proof build SHALL write an approvable plan from a completed Plan RED report

The `plan-proof.js build` subcommand SHALL read a completed Plan RED report (command `implement`) and a brief input that names the gate's stages, roles, shared inputs, expectations keyed by step number, and optional companion checks. It SHALL write one plan file to the path given by `--out` and SHALL NOT approve it.

#### Scenario: Step checks from plan_tests

- **WHEN** the report is completed and its `plan_tests` lists one or more steps
- **THEN** the build writes one check per step, with the command `["bash", "-c", test_command]` and the step's tests and the shared inputs as inputs

#### Scenario: Expected outcome of a step check

- **WHEN** the coordinator supplies `success` for a guards-only step, including guards accepted outside the report, or `assertion-failure` otherwise
- **THEN** the check uses that expectation without inferring it from report flags

#### Scenario: Incomplete gate input

- **WHEN** the coordinator omits a reported step's expectation or supplies one for an unknown step
- **THEN** the builder rejects the gate input and names the step

#### Scenario: Closure-only report

- **WHEN** the report is completed and `plan_tests` is an empty list
- **THEN** the build writes one `manifest-verify` check with the report's `test_command` and expects `success`

#### Scenario: Report that cannot build a plan

- **WHEN** the report status is not `completed`, or the report lacks `plan_tests` or a required `test_command`
- **THEN** the build fails and names the reason, and writes no plan file

#### Scenario: Existing output file

- **WHEN** the file named by `--out` already exists
- **THEN** the build fails and leaves the file unchanged

### Requirement: plan-proof build output SHALL require a coordinator review and approve

The plan written by `build` SHALL NOT count as an approval. The coordinator SHALL review the plan and then run `approve` on it.

#### Scenario: Approval after build

- **WHEN** `build` has written a plan file
- **THEN** no approval exists until the coordinator runs `approve` on that plan file

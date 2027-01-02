# tool-missing-information-output Specification

## Purpose

TBD - created by archiving change each-these-cases-can-solved. Update Purpose after archive.

## Requirements

### Requirement: The check-delta-headers help states that RENAMED sections are skipped

The help of `sai/tools/check-delta-headers.js` SHALL state that only the ADDED, MODIFIED and REMOVED sections are checked, and that RENAMED is skipped, so that a MODIFIED requirement under its new name is reported as `MODIFIED_MISSING`.

#### Scenario: The help names the skipped section

- **WHEN** the help of `check-delta-headers.js` is requested
- **THEN** the help states that RENAMED is skipped and that a MODIFIED requirement under its new name is reported as `MODIFIED_MISSING`

### Requirement: The plan-git help describes the paths file of every subcommand that accepts it

The help of every `sai/tools/plan-git.js` subcommand that accepts `--paths-file` SHALL describe the content of that file, and the general note SHALL share the same rule through one constant. The rule SHALL state that a directory stands for everything beneath it, except in `restore` and in `--changes-file`, which take file paths only.

#### Scenario: Each paths-file subcommand describes the file

- **WHEN** the help of a `plan-git.js` subcommand whose declared flags include `--paths-file` is requested
- **THEN** the help describes the content of the paths file

#### Scenario: The restore help does not offer a directory entry

- **WHEN** the help of `restore` is requested
- **THEN** the help states that `restore` takes file paths only

### Requirement: The issue-import help states which texts count as references

The help of the plan and explore subcommands of `sai/tools/issue-import.js` SHALL state which texts count as references, following the rules of `sai/tools/issue-precheck.js`. The plan help SHALL state that a missing or unchecked reference refuses the import. The explore help SHALL state that explore checks no reference itself and that the rules apply when `issue-precheck.js` check runs on the intake file that explore returns.

#### Scenario: The help separates references from other texts

- **WHEN** the help of the plan or explore subcommand of `issue-import.js` is requested
- **THEN** the help states what makes a backticked text a path or a symbol, and that the paths and symbols of the `Creates:` line are not references

#### Scenario: The plan help states the refusal

- **WHEN** the help of the plan subcommand of `issue-import.js` is requested
- **THEN** the help states which texts count as references and that a missing or unchecked reference refuses the import

#### Scenario: The explore help states that explore checks no reference

- **WHEN** the help of the explore subcommand of `issue-import.js` is requested
- **THEN** the help states which texts count as references and that explore checks no reference itself

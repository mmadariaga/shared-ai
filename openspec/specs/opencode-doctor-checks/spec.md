# opencode-doctor-checks Specification

## Purpose
TBD - created by archiving change opencode-v2-subagent-only. Update Purpose after archive.

## Requirements

### Requirement: The opencode version check runs only for the opencode harness
Doctor SHALL run the opencode version check only when it checks the opencode harness. A doctor run that checks only Claude Code SHALL NOT invoke the `opencode` binary.

#### Scenario: Claude Code-only check never invokes opencode
- **WHEN** doctor checks only the Claude Code harness
- **THEN** it runs no `opencode` command and reports no opencode version record

### Requirement: Doctor checks the version of an installed opencode
When opencode is installed, doctor SHALL run `opencode --version`, take the first `X.Y.Z` version in the output, and compare it with the minimum supported opencode version 2.2.0. A version below 2.2.0 SHALL be an error naming the installed and the minimum version. A version at or above 2.2.0 SHALL pass with ok severity. When the launcher on `PATH` leads to no program file, the command fails, or no version can be parsed from its output, doctor SHALL report a warning that the opencode version is unverified, never an error, so the exit code is unaffected. When the `opencode` executable is not found on `PATH`, opencode is not installed and doctor SHALL run no version check and report no version warning.

#### Scenario: Version below the minimum errors
- **WHEN** opencode is installed and `opencode --version` reports 2.1.9
- **THEN** the opencode version check reports an error naming installed version 2.1.9 and minimum version 2.2.0

#### Scenario: Version at or above the minimum passes
- **WHEN** opencode is installed and `opencode --version` reports 2.2.0 or a later version
- **THEN** the opencode version check passes with ok severity

#### Scenario: Missing executable means not installed
- **WHEN** the opencode user-global directory exists and the `opencode` executable is not found on `PATH`
- **THEN** doctor reports opencode as not installed with one informational line and runs no version check

#### Scenario: Broken launcher warns
- **WHEN** opencode is installed and its Windows launcher on `PATH` leads to no existing program file
- **THEN** the opencode version check reports a warning that names the launcher and says the version is unverified

#### Scenario: Failing command warns
- **WHEN** opencode is installed and `opencode --version` fails
- **THEN** the opencode version check reports a warning that the version is unverified

#### Scenario: Unparseable output warns
- **WHEN** opencode is installed and the `opencode --version` output contains no `X.Y.Z` version
- **THEN** the opencode version check reports a warning that the version is unverified

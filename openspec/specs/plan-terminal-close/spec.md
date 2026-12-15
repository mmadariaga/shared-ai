# plan-terminal-close Specification

## Purpose
TBD - created by archiving change expand-plan-unattended-terminal-handoff. Update Purpose after archive.

## Requirements

### Requirement: Build hint falls back to the project setting

Without a build hint override, the plan coordinator SHALL read `pr.publishAfterRun`: `no` SHALL give `--publish no`, and `yes`, `ask`, an absent key, an invalid value, and an unreadable setting SHALL give the bare `--publish` as a recommendation. It SHALL print the only build hint, and a failed or stopped run SHALL print none.

#### Scenario: No setting gives the bare recommendation

- **WHEN** a plan completes with an absent `pr.publishAfterRun`
- **THEN** the build hint names `/sai-build {name} --publish`

#### Scenario: A no setting gives --publish no

- **WHEN** a plan completes with `pr.publishAfterRun` read as `no`
- **THEN** the build hint names `/sai-build {name} --publish no`

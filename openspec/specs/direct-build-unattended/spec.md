# direct-build-unattended Specification

## Purpose

TBD - created by archiving change unattended-next-command-hints. Update Purpose after archive.

## Requirements

### Requirement: Direct Build accepts --unattended once and asks no question

`/sai-direct-build` SHALL accept `--unattended` on Claude Code and opencode, at most once. With the flag, the run SHALL ask no question: each answer SHALL resolve from its flag, then its project setting, then its default, or the run SHALL stop.

#### Scenario: An unattended Direct Build run with no flags answers from defaults

- **WHEN** `/sai-direct-build --unattended <issue-url>` runs with no publication or expert flag and no project setting for them
- **THEN** the run resolves publication to a pull request ready for review and the expert checkpoint to `auto`, and it asks no question

### Requirement: Direct Build resolves each unattended answer in a fixed order

For `expert.build`, `ask` SHALL apply as `auto`, and the default SHALL be `auto`. For `pr.publishAfterRun`, only `yes` and `no` SHALL answer the question; `ask` SHALL leave the default `yes` in effect.

#### Scenario: The ask value of the expert setting applies as auto

- **WHEN** `expert.build` is set to `ask` and `--unattended` is given without an `--expert` flag
- **THEN** the expert checkpoint runs in `auto` mode and no question is asked

### Requirement: Direct Build refuses --unattended with --expert ask

`/sai-direct-build` SHALL refuse a run that combines `--unattended` with `--expert ask` before it writes anything, and the refusal SHALL name the conflict.

#### Scenario: The conflicting flags stop the run before any write

- **WHEN** `/sai-direct-build --unattended --expert ask` is started
- **THEN** the command stops with a message that `--unattended` takes no `--expert ask`, and it writes no file

### Requirement: Direct Build keeps or creates the branch without assigning the issue

An unattended start SHALL stop before any branch action on an undelivered blocker. Otherwise an unattended document input SHALL keep the current branch. For an issue URL the command SHALL leave assignment unchanged and keep any current change branch regardless of issue id, otherwise creating a change branch from the base that `unattended-start-upstream-check` returns for the current branch. Detached HEAD SHALL create no branch.

#### Scenario: Existing change branch without issue id

- **WHEN** an issue with no undelivered blocker is imported on `feat/update-help`
- **THEN** the run stays on that branch without assigning the issue

#### Scenario: Creation fails

- **WHEN** a required branch cannot be created
- **THEN** the run stops before any agent starts and reports the cause

### Requirement: Direct Build reports automatic answers and decision stops

The closing report SHALL list each applied automatic answer. When user judgment is required the run SHALL stop, preserve the work, publish nothing and give the same invocation without `--unattended`.

#### Scenario: Decision required after implementation

- **WHEN** an obstacle requires the user's decision after local edits
- **THEN** the edits stay local and the report gives the answers applied and the attended recovery command

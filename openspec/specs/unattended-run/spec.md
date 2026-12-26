# unattended-run Specification

## Purpose

TBD - created by archiving change add-unattended-mode. Update Purpose after archive.

## Requirements

### Requirement: An unattended run asks no question

With `--unattended`, `/sai-plan`, `/sai-build`, `/sai-archive` and `/sai-direct-build` SHALL ask no question. Each unresolved choice SHALL take its unattended default or stop as the unattended rules or command card prescribe.

#### Scenario: A choice resolves to its default

- **WHEN** an unattended Build or Direct Build reaches an unanswered publication question
- **THEN** the answer is a request ready for review without asking

### Requirement: A flag, a recorded answer, or a setting answers before the unattended default

Each choice SHALL take its first source: an explicit flag, the answer recorded by the run being resumed, a `yes`/`no` setting (for the expert, `no` or `auto`), and then the unattended default, which is recorded like any other answer. A setting that is absent, invalid, or `ask` SHALL give the default. A recorded `ask` SHALL stay recorded and apply as `auto`. `--unattended` with `--expert ask` SHALL be refused at start.

#### Scenario: An explicit flag overrides the default

- **WHEN** a run is started with `--unattended --publish no`
- **THEN** the publication answer is `no` and the unattended publication default is not applied

### Requirement: Unattended publication stays off the default branch and a detached HEAD

Unattended Plan, Build and Direct Build SHALL neither push nor open or update a request from the default branch or detached HEAD. Commits SHALL stay local. An ambiguous destination SHALL skip publication. The report SHALL name each skipped publication and its cause.

#### Scenario: A plan on the default branch stays local

- **WHEN** an unattended Plan completes on the default branch
- **THEN** its commit stays local and the report names the cause

#### Scenario: Direct Build cannot publish

- **WHEN** an unattended Direct Build completes on the default branch or detached HEAD even with `--publish yes`
- **THEN** the report explains why neither push nor request was made

### Requirement: The unattended expert answer resolves to auto

An unset expert answer in an unattended run SHALL resolve to `auto`.

#### Scenario: An unset expert answer

- **WHEN** an unattended run has no expert answer from a flag, a recorded answer, or a setting
- **THEN** the expert answer is `auto`

### Requirement: An escalation stops an unattended run

An escalation in an unattended run SHALL stop the run, name the escalation in one line, keep the work, publish nothing, and give the recovery command. A pending escalation left by an earlier run SHALL stop the run again and SHALL name that a run without `--unattended` can answer it.

#### Scenario: A worker escalation stops the run

- **WHEN** an unattended run hits an escalation
- **THEN** the run stops, publishes nothing, keeps the work, and prints one line naming the escalation and the recovery command

### Requirement: The closing report lists each applied default

The closing report of an unattended run SHALL list each default that was applied, one line each.

#### Scenario: Defaults are listed at close

- **WHEN** an unattended run closes after applying a default
- **THEN** the closing report contains one line for that default

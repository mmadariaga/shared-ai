# claude-session-model Specification

## Purpose

TBD - created by archiving change claude-coordinators-inherit-session-model. Update Purpose after archive.

## Requirements

### Requirement: Claude Code coordinators inherit the session model
The Claude Code wrappers of the nine coordinator commands (`sai-explore`, `sai-plan`, `sai-build`, `sai-direct-build`, `sai-deep-review`, `sai-merge`, `sai-commit`, `sai-archive`, `sai-backfill`) SHALL declare neither `model` nor `effort`, so that each runs on the model of the user's Claude Code session.

#### Scenario: Coordinator wrapper frontmatter
- **WHEN** the Claude Code wrapper of any of the nine coordinator commands is read
- **THEN** its frontmatter contains no `model` line and no `effort` line

### Requirement: Install and setup remove coordinator tuning
On Claude Code, install and setup SHALL remove the `model` and `effort` lines from the nine coordinator wrappers of an existing project, and SHALL keep the `harness` line and the content after the customization marker.

#### Scenario: Refresh of an existing coordinator wrapper
- **WHEN** an existing project wrapper of a coordinator command carries `model` and `effort` lines and install or setup runs
- **THEN** both lines are removed, and the `harness` line and the customized content remain

### Requirement: Other Claude Code definitions keep their tuning
On Claude Code, utility commands, workers, and agents SHALL keep their configurable `model` and `effort` lines, and opencode SHALL keep its current behavior for all commands, agents, and presets.

#### Scenario: Utility command refresh
- **WHEN** install or setup refreshes a Claude Code utility command wrapper
- **THEN** its `model` and `effort` lines are kept as configured

### Requirement: Guided warming excludes coordinators
The guided cache-warming setup for Claude Code SHALL derive the main-session and agent-role models from utility commands only, and SHALL NOT use the coordinator commands.

#### Scenario: Guided warming pairs
- **WHEN** the guided cache-warming setup builds its Claude Code model pairs
- **THEN** no coordinator command contributes a pair, and the agent-role model comes from a utility command

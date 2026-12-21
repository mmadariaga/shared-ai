# sai-explore-claude-default Specification

## Purpose

TBD - created by archiving change model-setup-menu-order-and-sai-explore-default. Update Purpose after archive.

## Requirements

### Requirement: Claude Code sai-explore defaults to Sonnet with medium effort

The Claude Code command wrapper `commands/claude/sai-explore.md` SHALL declare `model: sonnet` and `effort: medium` in its frontmatter. The `command:sai-explore` entry of `sai/presets/claude/[sai-default]-Claude.json` SHALL hold the same values, and the pinned default table of `test/claude-default-preset-alignment.test.js` SHALL match them.

#### Scenario: Wrapper frontmatter

- **WHEN** the Claude Code `sai-explore` wrapper is read
- **THEN** its frontmatter SHALL contain `model: sonnet` and `effort: medium`

#### Scenario: Preset and alignment test

- **WHEN** the shipped Claude Code preset and the alignment test are compared with the wrapper
- **THEN** the `sai-explore` entries SHALL all carry `sonnet` and `medium`

### Requirement: The opencode default of sai-explore is unchanged

The change SHALL NOT alter the opencode `sai-explore` wrapper, its model, or its variant.

#### Scenario: opencode wrapper untouched

- **WHEN** the opencode `sai-explore` wrapper is compared before and after the change
- **THEN** its model and variant SHALL be identical

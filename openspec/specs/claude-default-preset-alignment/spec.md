# claude-default-preset-alignment Specification

## Purpose
Verify that all shipped Claude Code model and effort defaults match a pinned default table, while detecting unintended changes to generated opencode configuration. The distributed Claude preset `[sai-default]-Claude.json` is an alternative mix and is not the reference for the defaults.

## Requirements

### Requirement: Regression coverage checks all 32 pinned Claude Code default roles

The default-alignment regression test SHALL hold a pinned table of the shipped Claude Code model and effort per role, and SHALL compare both values for every role in that table against the corresponding canonical Claude Code source and generated installation projection. It SHALL require exactly 31 roles: 3 agent roles, 9 command roles, 15 worker roles, and 4 utility roles. Command and agent frontmatter SHALL contain exactly one explicit model line and exactly one explicit effort line. Managed-worker canonical settings SHALL be checked against the corresponding `claudeAgent` entry in the worker matrix.

#### Scenario: All role settings match the pinned table
- **WHEN** the regression test checks canonical and generated settings for all 31 pinned roles
- **THEN** it passes only when every role has exactly the pinned model and effort values and the expected role-family counts of 3 agent, 9 command, 15 worker, and 4 utility roles

#### Scenario: A model or effort differs or is absent
- **WHEN** a canonical source or generated projection has a model or effort mismatch, or command or agent frontmatter lacks an explicit effort line
- **THEN** the regression test fails

#### Scenario: Excluded commands remain outside the pinned table
- **WHEN** the regression test examines command membership in the pinned table
- **THEN** none of to-pr, to-backlog, from-backlog, or from-next-backlog-item is present

### Requirement: Regression coverage protects generated opencode output

The default-alignment regression test SHALL collect generated opencode agent, command wrapper, and configuration entries, normalize destination paths to relative forward-slash paths, sort entries by path, and fingerprint their paths and complete contents. It SHALL require exactly 38 entries and a recorded SHA-256 for the JSON-serialized entry array.

#### Scenario: Claude Code defaults change without changing opencode output
- **WHEN** the regression test generates opencode agents, command wrappers, and configuration
- **THEN** the 38-entry output retains the recorded fingerprint `3ceb19b5d6b5828fc6c690617da295331b76bde2cbf21e2bd9e9e05158f092d7`

#### Scenario: Generated opencode output changes
- **WHEN** a generated opencode agent, command wrapper, or configuration entry changes its path or contents
- **THEN** the unchanged-output assertion fails

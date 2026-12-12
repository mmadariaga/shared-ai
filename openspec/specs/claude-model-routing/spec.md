# claude-model-routing Specification

## Purpose

Defines the model and effort metadata Claude Code SAI wrappers declare.

## Requirements

### Requirement: Claude SAI wrappers SHALL declare the updated model and effort metadata

The affected Claude command wrappers SHALL use the model and effort assignments implemented in the command frontmatter, which equal the `command:*` and `utility:*` entries of `sai/presets/claude/[sai-default]-Claude.json`.

#### Scenario: Claude wrapper metadata is loaded
- **WHEN** the affected Claude SAI wrapper frontmatter is read
- **THEN** `sai-explore`, `sai-plan`, `sai-build`, `sai-direct-build`, `sai-deep-review`, `sai-backfill`, `sai-archive`, `sai-merge`, `sai-commit`, `sai-status`, and `sai-worktree` use `haiku`, and `sai-retire-docs` and `sai-retrospective` use `opus`

#### Scenario: Claude effort metadata is loaded
- **WHEN** a Claude wrapper with explicit effort metadata is read
- **THEN** `sai-explore`, `sai-plan`, `sai-build`, `sai-direct-build`, `sai-deep-review`, `sai-backfill`, and `sai-merge` use `high`; `sai-archive`, `sai-commit`, `sai-retire-docs`, `sai-retrospective`, `sai-status`, and `sai-worktree` use `medium`

# context-size-tool Specification

## Purpose
TBD - created by archiving change green-worker-context-rotation. Update Purpose after archive.

## Requirements

### Requirement: Context size of a session or subagent

The context-size tool SHALL take the id of a session or subagent and print as JSON the context tokens of its last real request. The source SHALL be chosen from the id, never from the harness that runs the tool.

#### Scenario: OpenCode session id

- **WHEN** the id starts with `ses_`
- **THEN** the tool SHALL query `opencode api` for the context usage of that session and print the `data.estimatedTotal` value as the context tokens

#### Scenario: Claude Code id

- **WHEN** the id is any other value
- **THEN** the tool SHALL look the id up in the Claude Code transcripts of the project root it receives

### Requirement: Claude Code context tokens

On Claude Code, the tool SHALL compute the context tokens of the last real request as `input + cache_read + cache_creation` and SHALL read the transcripts through the reader in `sai/tools/claude-transcripts.js`.

#### Scenario: Last real request measured

- **WHEN** the transcript of the id holds one or more real requests
- **THEN** the tool SHALL print the sum of input, cache read, and cache creation tokens of the last of them

### Requirement: Failure to measure

When the tool cannot measure the context, it SHALL exit with an error and SHALL NOT print a figure of its own.

#### Scenario: Unknown id

- **WHEN** no transcript or OpenCode session matches the id
- **THEN** the tool SHALL exit with an error and print no context figure

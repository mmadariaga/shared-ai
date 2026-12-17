# completion-message-simplification Specification

## Purpose
TBD - created by archiving change simplify-existing-implementation. Update Purpose after archive.

## Requirements

### Requirement: Review and audit completion stop messages SHALL NOT include a change path suffix

`sai/commands/review/coordinator.md` and `sai/commands/audit/coordinator.md` are segments of `/sai-deep-review` and SHALL print no completion message of their own; the `/sai-deep-review` close SHALL end with exactly `Deep review done.` and SHALL NOT append `in openspec/changes/{name}/` or any path reference.

#### Scenario: review completion message
- **WHEN** the command catalog is read
- **THEN** no `/sai-5-review` or `/sai-4-review` command exists, and the review segment prints no `"Review done."` line

#### Scenario: audit completion message
- **WHEN** an audit cycle of `/sai-deep-review` completes
- **THEN** the segment prints no `"{Audit} audit done."` line, and the run's close ends with exactly `"Deep review done."` — no path suffix

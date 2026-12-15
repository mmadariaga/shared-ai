# explore-idea-list-binding-delegation Specification

## Purpose
TBD: Define the purpose of the explore idea-list binding delegation capability.

## Requirements

### Requirement: The explore idea-list binding SHALL pin the harness field mapping while delegating policy and mechanics

No explore idea-list binding SHALL exist. No harness SHALL pin a label field or a machine-readable marker field for a phase-A stage TODO or a phase-B idea list, because both surfaces are retired and their step files are deleted.

#### Scenario: Claude Code renders the explore idea list
- **WHEN** `sai-explore` starts on Claude Code
- **THEN** it loads no `sai/adapters/claude/idea-list-render.md` file and pins no `description` marker

#### Scenario: opencode renders the explore idea list
- **WHEN** `sai-explore` starts on opencode
- **THEN** it loads no `sai/adapters/opencode/idea-list-render.md` file and pins no `priority` marker

#### Scenario: Existing idea-list behavior remains unchanged
- **WHEN** an idea list would previously be marked, cleared, or set in progress
- **THEN** no labels, statuses, render timing, marker vocabulary, or coordinator-only emission exists

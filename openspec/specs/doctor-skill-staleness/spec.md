# doctor-skill-staleness Specification

## Purpose

Defines how `doctor` detects stale OpenSpec skills and tolerates an absent CLI or absent skills.

## Requirements

### Requirement: OpenSpec skill staleness detection

For each project-local OpenSpec skill (an `openspec-*` skill directory under the project-local skills location of an installed harness, such as `.claude/skills/` or `.opencode/skills/`), the doctor SHALL read the skill's `generatedBy` frontmatter value and compare it against the installed OpenSpec CLI version (as reported by `openspec --version`). A skill whose `generatedBy` does not match the CLI version SHALL be flagged as stale, with a recommendation to re-run `openspec init`. The `.github/skills` directory of the project is always checked.

#### Scenario: version match is not stale
- **WHEN** a project-local OpenSpec skill's `generatedBy` equals the installed OpenSpec CLI version
- **THEN** the doctor reports that skill as current and does not flag it

#### Scenario: version mismatch is flagged stale
- **WHEN** a project-local OpenSpec skill's `generatedBy` differs from the installed OpenSpec CLI version
- **THEN** the doctor flags the skill as stale, naming the skill and both versions, and recommends re-running `openspec init`

#### Scenario: missing generatedBy is reported
- **WHEN** a project-local OpenSpec skill has no `generatedBy` frontmatter
- **THEN** the doctor reports that the skill's `generatedBy` could not be read rather than silently passing it

### Requirement: staleness check tolerates absent CLI or skills

The staleness check SHALL degrade gracefully: when no project-local OpenSpec skill exists, it SHALL report nothing to check rather than failing; when the OpenSpec CLI version cannot be determined, it SHALL report the comparison as indeterminate rather than flagging every skill as stale.

#### Scenario: no skills present
- **WHEN** the project contains no project-local `openspec-*` skill directory
- **THEN** the doctor reports there are no OpenSpec skills to check

#### Scenario: CLI version unavailable
- **WHEN** the OpenSpec CLI version cannot be determined
- **THEN** the doctor reports the staleness comparison as indeterminate rather than flagging skills as stale

### Requirement: staleness check omits skills of harnesses that are not installed

The staleness check SHALL omit the project-local skills directory of a harness that is not installed. When no skill is left to check after the omission, the doctor SHALL report that there is nothing to check.

#### Scenario: uninstalled harness skills are omitted
- **WHEN** the project has `.claude/skills/openspec-*` directories but Claude Code is not installed
- **THEN** the doctor does not read those directories and reports no staleness record for them

#### Scenario: nothing left to check
- **WHEN** the only project-local `openspec-*` skill directories belong to harnesses that are not installed
- **THEN** the doctor reports that there is nothing to check

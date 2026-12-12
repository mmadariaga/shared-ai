# claude-command-seeds Specification

## Purpose
TBD - created by archiving change update-claude-factory-models-efforts. Update Purpose after archive.

## Requirements

### Requirement: Utility command seed defaults

The Claude Code sai-commit wrapper SHALL declare model haiku with effort medium. The sai-status and sai-worktree wrappers SHALL declare model haiku with effort medium. The sai-retire-docs and sai-retrospective wrappers SHALL declare model opus with effort medium. These shipped defaults SHALL match their command or utility entries in the pinned default table in `test/claude-default-preset-alignment.test.js` and in `sai/presets/claude/[sai-default]-Claude.json`.

#### Scenario: Utility factory seed is observed
- **WHEN** a fresh install materializes the Claude Code sai-commit command wrapper
- **THEN** its frontmatter declares model haiku with effort medium

#### Scenario: Status and worktree factory seeds are observed
- **WHEN** a fresh install materializes the Claude Code sai-status and sai-worktree command wrappers
- **THEN** both wrappers declare model haiku with effort medium

#### Scenario: Documentation retirement factory seed is observed
- **WHEN** a fresh install materializes the Claude Code sai-retire-docs command wrapper
- **THEN** its frontmatter declares model opus with effort medium

#### Scenario: Retrospective factory seed is observed
- **WHEN** a fresh install materializes the Claude Code sai-retrospective command wrapper
- **THEN** its frontmatter declares model opus with effort medium

### Requirement: Security command seed defaults

The Claude Code sai-5-security command wrapper SHALL declare model sonnet with effort high, matching `command:sai-5-security` in the pinned default table in `test/claude-default-preset-alignment.test.js`.

#### Scenario: Security factory seed is observed
- **WHEN** a fresh install materializes the Claude Code sai-5-security command wrapper
- **THEN** its frontmatter declares model sonnet with effort high

### Requirement: Orchestrator command seeds follow the preset

The Claude Code command wrapper defaults SHALL match each corresponding command entry in the pinned default table in `test/claude-default-preset-alignment.test.js`, which holds the values of `sai/presets/claude/[sai-default]-Claude.json`. The `sai-explore`, `sai-plan`, `sai-build`, `sai-direct-build`, `sai-deep-review`, `sai-backfill`, and `sai-merge` wrappers SHALL declare model haiku with effort high. The `sai-archive` wrapper SHALL declare model haiku with effort medium.

#### Scenario: Orchestrator factory seed is observed
- **WHEN** a fresh install materializes the Claude Code sai-backfill command wrapper
- **THEN** its frontmatter declares model haiku with effort high

#### Scenario: Build command default follows the preset
- **WHEN** a fresh install materializes the Claude Code sai-build command wrapper
- **THEN** its frontmatter declares model haiku with effort high, and no Claude Code orchestrator command wrapper with a preset entry declares model opus

# generic-agent-name-migration Specification

## Purpose
Provide consistent generic agent identities across supported harnesses and migrate legacy opencode definitions without losing configured models or unrelated user files.

## Requirements

### Requirement: Shared Generic Agent identities

Both Claude Code and opencode SHALL expose budget-explorer, budget-executor, and budget-subagent as the generic research, execution, and task agent names. SAI SHALL preserve their existing responsibilities and model defaults, update active dispatch bindings, capability grants, preset target keys, customization inventory, tests, and documentation, and install no old-name compatibility aliases.

#### Scenario: Fresh installation uses common names

- **WHEN** SAI installs either supported harness into a fresh destination
- **THEN** the three budget-* generic agents are available with unchanged role behavior and shipped model settings, and no explore, executor, or budget alias is installed

#### Scenario: Dispatch and preset names agree

- **WHEN** SAI projects opencode worker permissions or reads shipped presets and budget bindings
- **THEN** every generic-agent target uses its matching budget-* name while internal capability-role identifiers remain unchanged

### Requirement: Legacy opencode settings migration

Opencode installation SHALL retire exact agents/explore.md, agents/executor.md, and agents/budget.md paths globally and in the project being refreshed when their content matches a managed variant of the retirement record. An unrecognized retired copy SHALL be preserved with an installer notice, and doctor SHALL report it as an unrecognized retired copy. Installation SHALL NOT transfer a retired file's model, variant, or text to budget-explorer.md, budget-executor.md, or budget-subagent.md. Current-name definitions SHALL preserve their own tuning and customization suffix. Absent global replacements SHALL receive shipped defaults; missing local replacements SHALL NOT be created. Native handling of structured models and optional variant absence SHALL remain for current-name files without sidecars. Claude Code Generic Agent names SHALL remain unchanged.

#### Scenario: Owned predecessor settings survive migration
- **WHEN** a legacy agent has custom settings and its replacement is absent
- **THEN** installation deletes the recognized declared predecessor and seeds an absent global replacement from shipped defaults, without transferring old settings

#### Scenario: Existing replacement settings take precedence
- **WHEN** legacy and current-name regular files both exist with different settings
- **THEN** installation removes a recognized declared predecessor and retains the current-name settings without importing or reporting a migration conflict

#### Scenario: Repeat installation preserves settings
- **WHEN** installation runs again after retired-name cleanup
- **THEN** current-name settings and suffixes remain intact, absent retired paths are no-ops, and no old-name alias is created

### Requirement: Protected migration destinations and cleanup

Installation SHALL inspect current-name Generic Agent destinations before reading or writing. A symlink, dangling link, directory, or other non-regular destination SHALL be skipped with a manual-review notice and its target left unchanged. Retired predecessor cleanup SHALL be independent of replacement success: a regular predecessor is deleted only when its content matches a managed variant, and a file symlink is unlinked without touching its target. An unrecognized regular predecessor SHALL be preserved with a notice. Linked ancestor directories below the harness root SHALL be traversed; a destination that is a directory or other non-regular, non-link entry SHALL be skipped without recursive or external deletion.

#### Scenario: Linked destination with predecessor
- **WHEN** a current-name destination is linked and a regular legacy predecessor exists
- **THEN** installation leaves the current link and target unchanged with a notice, retires a recognized predecessor, and preserves an unrecognized predecessor with a notice

#### Scenario: Linked destination without predecessor
- **WHEN** a new-name destination is a symbolic link without a legacy predecessor
- **THEN** installation skips the destination before any read or write and leaves the target unchanged

#### Scenario: Blocked replacement does not consume predecessor
- **WHEN** a replacement is a directory or other non-regular entry and a regular retired predecessor exists
- **THEN** installation skips the replacement and independently retires a recognized predecessor, preserving an unrecognized copy with a notice

#### Scenario: Modified predecessor is protected
- **WHEN** a declared retired predecessor is edited, a file symlink, or a directory
- **THEN** installation preserves the edited regular file that matches no managed variant with a notice, unlinks the file symlink without touching its target, and skips the directory; linked ancestors below the harness root are traversed

#### Scenario: Partial migration resumes
- **WHEN** a blocked current-name replacement later becomes available
- **THEN** reinstallation preserves completed current-name settings and seeds an absent global replacement from defaults, not from retired settings

### Requirement: Manual overrides and lifecycle protection

Installation SHALL refresh existing current-name managed local definitions and clean declared retired paths in the current project for selected harnesses under the managed content gate: a recognized copy is retired, and an unrecognized copy is preserved with a notice. setup SHALL refresh both harnesses in its named project. Other projects and unrelated filenames SHALL remain unchanged. Legacy global configuration agent-map entries SHALL remain outside installer ownership; guidance SHALL explain that agent.explore can still override the built-in explore and external references, permissions, and custom presets need current names. Doctor SHALL ignore tuning and user suffixes when checking managed content. Uninstall SHALL preserve custom instruction suffixes and other body changes. The retired opencode explore, executor, and budget declarations SHALL list the exact and tunable-stripped hashes of the files every shipped revision actually installed, so guarded uninstall removes untouched or only-retuned copies and retains edited ones. Historical decisions SHALL remain unchanged.

#### Scenario: Local definitions remain untouched
- **WHEN** installation finds the current project's declared retired agent and current-name managed overrides
- **THEN** it deletes a recognized retired file or preserves an unrecognized one with a notice, and refreshes only existing current-name definitions, preserving their tuning and suffixes and leaving other projects alone

#### Scenario: Doctor accepts migrated tunables
- **WHEN** current-name definitions match managed content and carry custom tuning or suffix text
- **THEN** doctor accepts the managed identity without treating user-owned regions as divergence

#### Scenario: Uninstall protects divergent new-name files
- **WHEN** uninstall considers a renamed generic agent whose managed content was modified
- **THEN** it retains the modified file while eligible managed new-name files remain in the normal deletion inventory

#### Scenario: Uninstall removes retuned retired generic agents
- **WHEN** uninstall finds a retired opencode explore, executor, or budget agent as an earlier release installed it, with or without changed model or variant
- **THEN** it deletes that file, while a copy with edited instructions is retained

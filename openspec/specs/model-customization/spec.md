# model-customization Specification

## Purpose

TBD - created by archiving change claude-coordinators-inherit-session-model. Update Purpose after archive.

## Requirements

### Requirement: Coordinators are shown as session inherited
In `setup` for Claude Code, the nine coordinator commands SHALL appear in the `Orchestrators` group with `session inherited` as their model, SHALL NOT be selectable, and SHALL remain non-selectable with Ctrl+A in customize and reset.

#### Scenario: Customize list with coordinators
- **WHEN** the user opens model customization for Claude Code
- **THEN** the nine coordinator rows show `session inherited` with no selection box, and Space, Enter, and Ctrl+A skip them

#### Scenario: Orchestrators scope
- **WHEN** the user opens the `Orchestrators` scope
- **THEN** the coordinator rows are listed, and the user can only go back

### Requirement: Presets exclude coordinators
Saving a Claude Code preset SHALL include no coordinator entry. Loading a preset SHALL ignore coordinator keys without an error and SHALL apply its remaining entries; a preset that holds only coordinator keys SHALL change nothing.

#### Scenario: Saving a Claude Code preset
- **WHEN** the user saves a Claude Code preset
- **THEN** the saved file has no coordinator entry

#### Scenario: Loading an older preset
- **WHEN** the user loads a preset that contains coordinator entries
- **THEN** those entries are ignored, the other entries apply, and no error is raised

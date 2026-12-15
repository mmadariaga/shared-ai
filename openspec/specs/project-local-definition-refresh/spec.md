# project-local-definition-refresh Specification

## Purpose
Refresh existing managed command and agent overrides in the selected project without creating missing local definitions or changing unrelated projects and files.

## Requirements

### Requirement: Refresh existing managed definitions in the selected project only

Installation SHALL refresh existing manifest-owned commands and agents in the current project's .claude or .opencode root for selected harnesses; setup <project-path> SHALL refresh both harnesses in that named project. On Claude Code the project is the top-level directory of the git work tree that contains the current directory, and the installer and setup SHALL also create the project's missing command wrappers from the `claude-commands` projection. Candidates SHALL derive from customizable-copy and tunable-seed projections. Refresh SHALL retain destination tuning and exact customization suffixes, replace other managed content, and clean declared retired paths in the same root under the managed content gate: a recognized copy is retired, and an unrecognized copy is preserved with a notice. It SHALL NOT create any other missing local definition, such as a missing agent or an opencode command, or any replacement alias, scan other projects, or rewrite unrelated filenames. Missing roots SHALL remain absent. Current local definitions SHALL be skipped if the harness root, definition directory, or definition path is symbolic-linked or non-regular, with a notice where applicable. A symbolic-linked or non-regular project harness root SHALL skip retired-path cleanup as well, with one notice, because its target may be shared with other projects. When a recognized retired copy's record declares `customizationsTo` and the transfer needs a successor that does not exist, refresh SHALL preserve the recognized copy and report the failed carry, following the customization-carry preservation rule.

#### Scenario: Current local overrides are refreshed
- **WHEN** installation runs in a project with stale managed command and agent overrides
- **THEN** their managed content is refreshed while their tuning and suffixes survive

#### Scenario: Setup refreshes both harnesses
- **WHEN** setup targets a project with existing overrides for Claude Code and opencode
- **THEN** it refreshes both harnesses in that project without scanning others

#### Scenario: Missing and unrelated definitions remain untouched
- **WHEN** a project lacks some managed definitions and has unrelated user files
- **THEN** refresh creates no missing agent or opencode definition, creates no missing Claude Code command wrapper outside the `claude-commands` projection, and leaves unrelated filenames and other projects unchanged

#### Scenario: Linked current definition is skipped
- **WHEN** a local definition or its harness root or definition directory is a symbolic link
- **THEN** refresh skips that definition without changing its target

#### Scenario: Retirement does not create local replacements
- **WHEN** a project has a retired agent whose retirement record needs no customization carry and no current-name replacement
- **THEN** refresh deletes a recognized retired file or preserves an unrecognized one with a notice, without transferring settings or creating a local replacement

#### Scenario: Missing Claude Code wrapper is created in the git work tree
- **WHEN** installation runs in a subdirectory of a git work tree whose `.claude/commands/` lacks a `claude-commands` wrapper
- **THEN** the wrapper is created in `.claude/commands/` of the work tree's top-level directory with the manifest defaults

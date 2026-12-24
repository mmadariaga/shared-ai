# install-diagnosis Specification

## Purpose

TBD - created by archiving change claude-project-only-commands. Update Purpose after archive.

## Requirements

### Requirement: Doctor reports user-global Claude Code commands as errors

`doctor` SHALL report as an error every `claude-commands` file left in the Claude Code user-global root, because such a file shadows the project wrappers, but only when Claude Code is installed. The error SHALL recommend re-running the installer to retire the file, and `doctor` SHALL exit 1 while such a file exists.

#### Scenario: Leftover user-global wrapper fails the check

- **WHEN** `doctor` runs while Claude Code is installed and `sai-plan.md` from the `claude-commands` projection exists in the Claude Code user-global `commands/` directory
- **THEN** `doctor` reports an error naming the file as shadowing the project wrappers and exits 1

### Requirement: Doctor reports missing project wrappers for set-up projects

`doctor` SHALL report a warning for each Claude Code project wrapper that is missing in the project it runs in, only when that project has an `openspec/` directory and Claude Code is installed. The warning SHALL recommend `setup <dir>`. A project without an `openspec/` directory SHALL produce no missing-wrapper warning.

#### Scenario: Set-up project with a missing wrapper

- **WHEN** `doctor` runs in a project that has `openspec/`, lacks `.claude/commands/sai-plan.md`, and Claude Code is installed
- **THEN** `doctor` reports a warning for the missing `sai-plan.md` and recommends `setup <dir>`

#### Scenario: Project that never ran setup

- **WHEN** `doctor` runs in a project that has no `openspec/` directory
- **THEN** `doctor` reports no missing-wrapper warning for that project

### Requirement: Doctor checks Claude Code project wrappers of the repository root

When Claude Code is installed, `doctor` SHALL read the project wrappers, their fetch references, their customizable definitions, and their version skew from the top-level directory of the git work tree that contains the current directory. Outside a git work tree, or when Claude Code is not installed, `doctor` SHALL read no project wrapper for Claude Code.

#### Scenario: Doctor run from a subdirectory

- **WHEN** Claude Code is installed and `doctor` runs in `<repo>/packages/app`, whose git work tree is `<repo>`, and `<repo>/.claude/commands/sai-plan.md` is stale
- **THEN** `doctor` reports the stale project wrapper of `<repo>`

#### Scenario: Doctor run outside a repository

- **WHEN** `doctor` runs in a directory outside any git work tree
- **THEN** `doctor` reads no Claude Code project wrapper and reports no project-wrapper record for that directory

### Requirement: Uninstall lists user-global leftovers and keeps project wrappers

`uninstall` SHALL include the user-global `claude-commands` leftovers in its deletion plan. `uninstall` SHALL list each project wrapper of the current git work tree as kept and SHALL NOT delete it.

#### Scenario: Project wrapper is listed as kept

- **WHEN** `uninstall` runs in `<repo>` where `.claude/commands/sai-plan.md` exists
- **THEN** the output contains a line `Kept project wrapper (not deleted)` naming `<repo>/.claude/commands/sai-plan.md` and the file is not deleted

#### Scenario: User-global leftover is planned for removal

- **WHEN** `uninstall` runs while a `claude-commands` file exists in the Claude Code user-global root
- **THEN** the deletion plan includes that file

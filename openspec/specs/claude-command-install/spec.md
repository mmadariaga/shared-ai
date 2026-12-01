# claude-command-install Specification

## Purpose

TBD - created by archiving change claude-project-only-commands. Update Purpose after archive.

## Requirements

### Requirement: Claude Code command wrappers exist only in project roots

The installer SHALL NOT write any file of the `claude-commands` projection into the Claude Code user-global root. The `claude-commands` projection SHALL be written only into a project's `.claude/commands/` directory, by `setup <dir>` or by the installer when it runs inside a git work tree.

#### Scenario: Global install writes no Claude Code command wrapper

- **WHEN** the installer runs for Claude Code outside any project
- **THEN** no file of the `claude-commands` projection is written under the Claude Code user-global root

#### Scenario: Repository install writes the project wrapper

- **WHEN** the installer runs inside a git work tree whose `.claude/commands/` lacks a shared-ai command
- **THEN** the installer creates that command wrapper in `<repo>/.claude/commands/` using the manifest defaults

### Requirement: User-global Claude Code command copies are retired

The installer SHALL delete every user-global file of the `claude-commands` projection, including an edited file, without migrating its tunables. The installer output SHALL name each retired file.

#### Scenario: Edited user-global wrapper is retired

- **WHEN** the Claude Code user-global `commands/` directory holds an edited `sai-plan.md` from the `claude-commands` projection
- **THEN** the installer deletes that file and its output names the retired path

#### Scenario: Directory at a retired path is not deleted

- **WHEN** a path of the `claude-commands` projection in the user-global root is a directory
- **THEN** the installer leaves it in place and emits a notice that no recursive deletion was performed

### Requirement: Project wrappers are created and refreshed while keeping tunables

For each project, `setup <dir>` and the installer inside a git work tree SHALL create every missing project wrapper and SHALL refresh every existing one. A refresh SHALL keep the `model`, `effort`, and `harness` frontmatter lines and every byte after `<!-- User customizations below this line -->`, and SHALL replace the rest with the current definition.

#### Scenario: Refresh keeps the model tunable

- **WHEN** a project wrapper sets `model:` to a value other than the factory default and the installer refreshes it
- **THEN** the refreshed wrapper keeps that `model:` line and carries the current definition in its body

#### Scenario: Missing wrapper is created with defaults

- **WHEN** `setup <dir>` runs in a project whose `.claude/commands/` lacks `sai-backfill.md`
- **THEN** the command creates `sai-backfill.md` with the manifest defaults

### Requirement: Installer resolves the project from the git work tree

For Claude Code, the installer and the project-wrapper refresh SHALL take the project as the top-level directory of the git work tree that contains the current directory. Outside a git work tree the installer SHALL install only the global parts and SHALL emit a notice that each project needs `setup <dir>` for shared-ai commands on Claude Code.

#### Scenario: Subdirectory run targets the repository root

- **WHEN** the installer runs in `<repo>/packages/app`, which is inside a git work tree rooted at `<repo>`
- **THEN** the project wrappers are written to `<repo>/.claude/commands/`

#### Scenario: Run outside a repository writes no wrapper

- **WHEN** the installer runs in a directory outside any git work tree
- **THEN** no project wrapper is written and the output notes that `setup <dir>` installs the commands per project

### Requirement: Project wrappers never target the Claude Code user root

Before writing a project wrapper, the installer and `setup` SHALL compare the real path of `<project>/.claude` with the Claude Code user root. When they match, they SHALL write no project wrapper and SHALL emit a notice.

#### Scenario: Running from the home directory writes nothing

- **WHEN** `setup` runs in `$HOME` without `CLAUDE_CONFIG_DIR`, so that `$HOME/.claude` is the user root
- **THEN** no command file is written and the notice says that no project wrapper is written to the user root

### Requirement: Claude Code command customization reads the package source

The model customization of a Claude Code command SHALL read the command's current definition and its factory `model` and `effort` from the package source `commands/claude/`. A customization of a command whose project wrapper is missing SHALL be skipped with a notice that names `setup` for that project.

#### Scenario: Customization of a missing project wrapper is skipped

- **WHEN** the user chooses a model for `sai-backfill` in a project whose `.claude/commands/sai-backfill.md` does not exist
- **THEN** no file is written and the notice says the project wrapper is missing and that `setup` must run for the project first

### Requirement: opencode command installation is unchanged

The installer SHALL keep writing opencode commands to the opencode global root and SHALL keep the project overrides of opencode as they are. The project-only layout SHALL apply only to the Claude Code `claude-commands` projection.

#### Scenario: opencode command stays global

- **WHEN** the installer runs for opencode
- **THEN** the opencode command files are written to the opencode global root as before, and no project-scoped projection applies to them

### Requirement: Unknown project command reports the missing wrapper

When a `/sai-*` invocation reaches the `sai-commands` skill as text in a repository whose `.claude/commands/` has no file for that command, the skill SHALL say that the command is not installed in the project and that `setup <dir>` installs it, and SHALL then stop.

#### Scenario: Invocation with no project wrapper

- **WHEN** a `/sai-*` invocation reaches the `sai-commands` skill as text in a repository whose `.claude/commands/` has no file for that command
- **THEN** the reply says the command is not installed in the project and that `setup <dir>` installs it, and the skill stops

### Requirement: Project wrapper handling leaves .gitignore unchanged

The installer and `setup <dir>` SHALL NOT create or edit the project's `.gitignore` when they create or refresh project wrappers. Whether project wrappers are versioned in git or ignored SHALL remain the project's decision.

#### Scenario: Wrapper creation leaves .gitignore untouched

- **WHEN** `setup <dir>` creates project wrappers in a project whose `.gitignore` ignores `.claude/`
- **THEN** the bytes of `.gitignore` are unchanged and the missing wrappers are created

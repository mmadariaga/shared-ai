# npx-installer Specification

## Purpose

Define the npx-distributed shared-ai installer: package entry point, dependency rules, interactive target selection, file-copy rules, and per-harness file maps.

## Requirements

### Requirement: package-json-entry-point
The repo root MUST contain a `package.json` with `"name": "shared-ai"`, `"version": "1.0.0"`, `"bin": { "shared-ai": "bin/install.js" }`, `"files": ["bin", "commands", "sai", "skills", "configs", "openspec/schemas"]`, and `"engines": { "node": ">=18" }`.

#### Scenario: npx invocation resolves bin
- **WHEN** a user runs `npx github:mmadariaga/shared-ai`
- **THEN** npm fetches the repo and executes `bin/install.js` without requiring an npm registry publish

---

### Requirement: installer-shebang-and-no-deps

`bin/install.js` MUST start with `#!/usr/bin/env node`. Beyond Node.js built-in modules (`fs`, `path`, `os`, `readline`), the installer MAY use npm packages declared in `package.json` `dependencies`, which are installed when the package is fetched via `npx github:mmadariaga/shared-ai`. Any such dependency MUST be limited to genuine installer needs; the interactive tool-selection checklist and the file-copy paths SHALL continue to rely only on Node.js built-in modules. The first permitted dependency is `jsonc-parser`, used by `copyOpencodeConfig` to merge the `agent` block into an existing opencode config.

#### Scenario: declared dependency resolves under npx

- **WHEN** a user runs `npx github:mmadariaga/shared-ai` and the installer requires a package listed in `package.json` `dependencies`
- **THEN** the package resolves and loads at runtime without a separate manual `npm install`

#### Scenario: built-in-only interactive startup

- **WHEN** the installer starts and renders the interactive target checklist
- **THEN** it uses only Node.js built-in modules to render and handle the checklist

---

### Requirement: interactive-tool-selection
On startup the installer MUST display an interactive terminal checklist using `readline` that lists available targets: `Claude Code` and `Opencode`. Only `Opencode` is selected by default. The user navigates with arrow keys and toggles selection with space, confirming with enter.

#### Scenario: opencode selected by default
- **WHEN** the installer starts with no arguments
- **THEN** the checklist shows only `Opencode` pre-selected and `Claude Code` unchecked

#### Scenario: user deselects opencode and selects claude
- **WHEN** the user unchecks `Opencode`, checks `Claude Code`, and confirms
- **THEN** only Claude Code files are copied; no Opencode files are touched

#### Scenario: user deselects all
- **WHEN** the user deselects both targets and confirms
- **THEN** the installer prints "Nothing selected. Exiting." and exits with code 0

---

### Requirement: help-flag
The installer MUST support `--help` flag. When passed, it prints usage instructions and exits without showing the interactive prompt.

#### Scenario: help output
- **WHEN** user runs the installer with `--help`
- **THEN** it prints the available interaction keys and exits with code 0

---

### Requirement: os-aware-destination-resolution
The installer MUST resolve destination base paths through the shared resolver `skills/universal/fetch/harness-root.js`, which builds every default path under `os.homedir()` with `path.join`. The Claude base is the directory `CLAUDE_CONFIG_DIR` names when that variable is set and not blank, and otherwise `<home>\.claude\` on Windows (`process.platform === 'win32'`) and `~/.claude/` on Unix. The Opencode base is the directory `opencode debug paths` reports, else `XDG_CONFIG_HOME/opencode`, and otherwise `<home>\.config\opencode\` on Windows and `~/.config/opencode/` on Unix.

#### Scenario: windows path resolution
- **WHEN** `process.platform === 'win32'` and no root override applies
- **THEN** all destination paths are constructed under `os.homedir()` using `path.join` with backslash-compatible segments

#### Scenario: unix path resolution
- **WHEN** `process.platform !== 'win32'` and no root override applies
- **THEN** all destination paths are constructed under `os.homedir()` using `path.join`

#### Scenario: CLAUDE_CONFIG_DIR overrides the Claude base
- **WHEN** `CLAUDE_CONFIG_DIR` is set
- **THEN** every Claude Code destination path is constructed under that directory

### Requirement: source-path-resolution
All source file paths MUST be resolved relative to `bin/install.js` using `path.join(__dirname, '..', '<source-dir>')` so the script works regardless of cwd.

#### Scenario: nested invocation
- **WHEN** npx runs the script from an arbitrary working directory
- **THEN** source files are correctly located relative to the script itself

---

### Requirement: copy-rule-commands
Vendor command files (`commands/claude/*.md`, `commands/opencode/*.md`) MUST be skipped if the destination file already exists. No error is raised; the installer prints:
    Skipping <destination-path> (already exists)

SAI command files (`sai/commands/*.md`) MUST always be overwritten. Before overwriting, the installer MUST print:
    Overwriting <destination-path>
or, if the file does not exist:
    Creating <destination-path>

#### Scenario: existing vendor command skipped
- **WHEN** a `.md` file already exists at the destination vendor command path
- **THEN** it is not overwritten and the skip message is printed

#### Scenario: sai command always overwritten
- **WHEN** `sai/commands/*.md` is copied
- **THEN** the destination is always written and a log line is printed

---

### Requirement: copy-rule-instructions
Instruction files (`sai/instructions/*.md`) MUST be overwritten at the destination. Before overwriting, the installer MUST print:
    Overwriting <destination-path>

#### Scenario: instructions overwrite with warning
- **WHEN** `sai/instructions/*.md` is copied and the destination file already exists
- **THEN** the warning line is printed before the file is written

---

### Requirement: copy-rule-skills
All skill files (`skills/**/SKILL.md`) MUST always be overwritten at the destination. Before writing, the installer MUST print:
    Overwriting <destination-path>
or, if the file does not exist:
    Creating <destination-path>

#### Scenario: skill already installed
- **WHEN** a `SKILL.md` already exists at the target skill path
- **THEN** the file IS overwritten and the Overwriting message is printed

#### Scenario: skill not yet installed
- **WHEN** no `SKILL.md` exists at the target skill path
- **THEN** the file is copied, parent directories are created if needed, and the Creating message is printed

---

### Requirement: opencode-config-copy
`configs/opencode.jsonc` MUST be copied to `~/.config/opencode/opencode.jsonc` ONLY if neither `opencode.json` nor `opencode.jsonc` already exists in that directory. If either exists, the installer MUST apply the SAI external-directory permission merge to the existing file and, when the existing config carries `agent.explore`, `agent.executor`, or `agent.budget`, MUST emit the migration notice (see the `opencode-agent-migration-notice` capability) instead of printing manual instructions for adding an `agent` section.

#### Scenario: no existing opencode config
- **WHEN** neither `opencode.json` nor `opencode.jsonc` exists in the Opencode config dir
- **THEN** `opencode.jsonc` is copied there, carrying no `agent` block

#### Scenario: existing opencode config present
- **WHEN** `opencode.json` or `opencode.jsonc` already exists
- **THEN** the file is not copied; the installer merges the SAI permission into it
- **AND** no manual instructions for adding an `agent` section are printed
- **AND** if the existing config contains the three agent keys, the migration notice names them

---

### Requirement: claude-file-map
When Claude Code is selected, the installer MUST copy the following, and MUST NOT copy any file of the `claude-commands` projection (`commands/claude/*.md`) into the Claude Code user-global root; those files are installed per project only:

    Source                                             Destination (relative to the resolved Claude Code root)
    sai/commands/*.md                             →    sai/commands/
    sai/instructions/*.md                         →    sai/instructions/
    skills/universal/token-efficient-languages/SKILL.md → skills/token-efficient-languages/SKILL.md
    skills/claude/budget-explorer/SKILL.md        →    skills/budget-explorer/SKILL.md
    skills/claude/budget-executor/SKILL.md        →    skills/budget-executor/SKILL.md
    skills/claude/fetch/SKILL.md                  →    skills/fetch/SKILL.md
    skills/universal/budget/SKILL.md              →    skills/budget/SKILL.md

Any user-global file of the `claude-commands` projection left by an earlier install SHALL be retired by the installer, with its path named in the installer output.

#### Scenario: claude install copies all mapped files
- **WHEN** Claude Code is selected
- **THEN** all seven source paths (glob-expanded where wildcards used) are copied to the correct destinations under the resolved Claude Code root (`CLAUDE_CONFIG_DIR`, else `~/.claude/`)

#### Scenario: claude install writes no command wrapper to the user root
- **WHEN** Claude Code is selected and the installer runs
- **THEN** no file of `commands/claude/*.md` is written under the resolved Claude Code root, and each user-global copy left by an earlier install is deleted and named in the output

### Requirement: opencode-file-map
When Opencode is selected, the installer MUST copy:

    Source                                             Destination (relative to the resolved opencode root)
    commands/opencode/*.md                        →    commands/
    sai/commands/*.md                             →    sai/commands/
    sai/instructions/*.md                         →    sai/instructions/
    skills/universal/token-efficient-languages/SKILL.md → skills/token-efficient-languages/SKILL.md
    skills/opencode/budget-explorer/SKILL.md      →    skills/budget-explorer/SKILL.md
    skills/opencode/budget-executor/SKILL.md      →    skills/budget-executor/SKILL.md
    skills/universal/budget/SKILL.md              →    skills/budget/SKILL.md
    skills/opencode/fetch/SKILL.md                →    skills/fetch/SKILL.md
    configs/opencode.jsonc                        →    opencode.jsonc (conditional — see opencode-config-copy)

#### Scenario: opencode install copies all mapped files
- **WHEN** Opencode is selected
- **THEN** all nine source paths are processed per their copy rules under the resolved opencode root (the reported config directory, else `XDG_CONFIG_HOME/opencode`, else `~/.config/opencode/`)

### Requirement: post-install-reminder
After all copies complete, the installer MUST print:

    Reminder: run 'openspec init --tools claude' (or --tools opencode) in each project,
    then copy the openspec/schemas folder from this repo into the project root.

#### Scenario: reminder always shown
- **WHEN** the installer finishes copying at least one target
- **THEN** the reminder is printed regardless of which targets were selected

### Requirement: package-lock-root-metadata-alignment

The root package entry in `package-lock.json` SHALL record both existing executable mappings, `shared-ai` to `bin/install.js` and `sai-state` to `bin/sai-state.js`, and the existing package.json Node engine requirement `>=22`.

This requirement records lockfile metadata reconciliation, not a change to package.json or the introduction of a new executable.

#### Scenario: Root lockfile metadata is inspected

- **WHEN** the root package entry in package-lock.json is inspected
- **THEN** its executable mappings include shared-ai and sai-state and its Node engine requirement is >=22, matching package.json.

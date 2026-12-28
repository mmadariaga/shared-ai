# shared-ai-uninstall Specification

## Purpose

Define the uninstall subcommand: deletion-set enumeration, dry-run audit mode, confirmation gates, hash-guarded deletion, and the excluded targets that are never modified.

## Requirements

### Requirement: uninstall subcommand routing
`bin/install.js` SHALL route the `uninstall` subcommand to a new `bin/uninstall-flow.js` module, alongside the existing `install` and `setup` routes. The router SHALL invoke the module's `main()` and, on a rejected promise, print the error and exit with a non-zero code, mirroring the existing `install` and `setup` routing. The installer's `--help` usage line and its unknown-subcommand error message SHALL both name `uninstall` as a valid subcommand (i.e. `[install|setup|uninstall]`).

#### Scenario: uninstall routes to the uninstall module
- **WHEN** a user runs `npx shared-ai uninstall`
- **THEN** `bin/install.js` invokes `bin/uninstall-flow.js`'s `main()` rather than the install or setup flow

#### Scenario: unknown subcommand still errors
- **WHEN** a user runs `npx shared-ai` with a subcommand that is not `install`, `setup`, or `uninstall`
- **THEN** the CLI prints an unknown-subcommand message listing the valid subcommands (including `uninstall`) and exits non-zero

#### Scenario: help text lists uninstall
- **WHEN** a user runs `npx shared-ai --help`
- **THEN** the printed usage line names `uninstall` alongside `install` and `setup`

### Requirement: uninstall argument validation
The `uninstall` subcommand SHALL recognize exactly two flags — `--dry-run` and `--yes` — and SHALL take no positional arguments (the uninstall target set is user-global and fixed, not path-parameterized). When invoked with an unexpected positional argument or an unrecognized flag, the flow SHALL print an explicit error naming the offending token and exit non-zero without deleting any file.

#### Scenario: positional argument is rejected
- **WHEN** a user runs `npx shared-ai uninstall /some/path`
- **THEN** the flow prints an error naming the unexpected argument, deletes nothing, and exits non-zero

#### Scenario: unrecognized flag is rejected
- **WHEN** a user runs `npx shared-ai uninstall --force`
- **THEN** the flow prints an error naming the unrecognized flag, deletes nothing, and exits non-zero

### Requirement: symmetric deletion-set enumeration
The uninstall deletion set SHALL be derived by symmetric enumeration from the same source-to-destination logic that produces the Claude Code and opencode install copy lists, computed against the same global harness roots the installer uses, as resolved by the shared resolver `skills/universal/fetch/harness-root.js` when no explicit base is passed (`CLAUDE_CONFIG_DIR`, else `~/.claude`, on Claude Code; the reported opencode config directory, else `XDG_CONFIG_HOME/opencode`, else `~/.config/opencode`, on opencode). It SHALL contain the destinations those two install functions write, and on Claude Code it SHALL also contain every `claude-commands` file left in the resolved user-global root by an earlier install, because those files are retired by the installer. It SHALL NOT enumerate or resolve a Copilot installation surface. It SHALL NOT enumerate a root other than the resolved one. The project wrappers of the current git work tree are not part of the deletion set: `uninstall` SHALL list each of them as kept and SHALL NOT delete it.

#### Scenario: deletion set mirrors surviving install destinations
- **WHEN** the uninstall flow computes its deletion set for a given editor target
- **THEN** it contains the exact opencode destinations and the Claude Code destinations the install functions write, plus the user-global `claude-commands` leftovers
- **AND** no Copilot destination is enumerated

#### Scenario: Copilot enumeration is absent
- **WHEN** uninstall runs after this change
- **THEN** no `enumerateCopilot` function or Copilot base-path resolver participates in enumeration
- **AND** the flow does not attempt to clean up orphaned Copilot files

#### Scenario: uninstall enumerates only the resolved Claude Code root
- **WHEN** `CLAUDE_CONFIG_DIR` is set and uninstall runs with no explicit base
- **THEN** every Claude Code destination in the deletion set lies under the directory `CLAUDE_CONFIG_DIR` names, and none under `~/.claude`

#### Scenario: project wrappers are listed and kept
- **WHEN** uninstall runs in a git work tree that holds `.claude/commands/sai-plan.md`
- **THEN** the output lists that project wrapper as kept, and the file is not deleted

### Requirement: Copilot retirement is not a cleanup-only uninstall path

The uninstall flow SHALL not retain a Copilot-only cleanup mode, legacy Copilot sweeper, or alternate Copilot path resolver. Machines upgraded without first running uninstall MAY retain orphaned Copilot files; the supported uninstall behavior remains limited to the surviving Claude Code and opencode inventories.

#### Scenario: Upgrade skips prior uninstall
- **WHEN** a user upgrades without uninstalling the previous Copilot-enabled release
- **THEN** orphaned Copilot files are not treated as an uninstall error or cleanup obligation
- **AND** no destructive Copilot cleanup is attempted

### Requirement: Upgrade notice explains the required pre-upgrade uninstall

The release documentation for this change SHALL tell existing GitHub Copilot users to run the current uninstall command before upgrading. The notice SHALL explain that skipping uninstall may leave orphaned Copilot files and that the new supported uninstall flow intentionally does not clean them up.

#### Scenario: Existing Copilot user reads the upgrade notice
- **WHEN** a user reads the release documentation for the harness retirement
- **THEN** it instructs the user to run uninstall before upgrading
- **AND** it states the consequence of skipping that step and the absence of a cleanup-only path

#### Scenario: no manifest file is read or required
- **WHEN** the uninstall flow runs on a machine that never wrote an install manifest
- **THEN** it computes the deletion set from the install enumeration logic and does not read, require, or error on the absence of any manifest file

### Requirement: dry-run audit mode
When invoked with `--dry-run`, the uninstall flow SHALL print an operation plan and make no filesystem modifications, then exit with code 0. Each plan entry SHALL report the destination path, the action, whether the file exists on disk, and whether its on-disk content hash matches the canonical repo version.

#### Scenario: dry-run prints the plan and touches nothing
- **WHEN** a user runs `npx shared-ai uninstall --dry-run`
- **THEN** the flow prints one plan line per deletion-set path showing path, action, exists-on-disk, and hash-matches-canonical, deletes nothing, and exits 0

#### Scenario: dry-run does not prompt
- **WHEN** a user runs `npx shared-ai uninstall --dry-run`
- **THEN** no confirmation prompt is shown, because dry-run performs no destructive action

#### Scenario: plan carries version-skew upgrade guidance
- **WHEN** the plan is printed (in dry-run or before a destructive run)
- **THEN** it includes a note that the deletion set reflects the currently-resolved package version, and that a user who has upgraded since installing may run `npx shared-ai install` first to normalize on-disk files before uninstalling

### Requirement: confirmation gate by default
An interactive `uninstall` run without `--yes` and without `--dry-run` SHALL print the deletion plan and ask the user to confirm before deleting any file. If the user declines, no file SHALL be deleted and the flow SHALL exit without modifying the filesystem. The confirmation SHALL be presented through the harness's native option-picker where one exists, per the closed-choice-prompts rule.

#### Scenario: user confirms deletion
- **WHEN** a user runs `npx shared-ai uninstall`, the plan is printed, and the user confirms
- **THEN** the flow proceeds to delete the eligible files

#### Scenario: user declines deletion
- **WHEN** a user runs `npx shared-ai uninstall`, the plan is printed, and the user declines
- **THEN** no file is deleted and the flow exits without modifying the filesystem

### Requirement: yes flag skips confirmation
When invoked with `--yes` (and without `--dry-run`), the uninstall flow SHALL skip the confirmation prompt and proceed directly to deletion, for CI and scripted use. `--yes` SHALL NOT suppress the hash-guard warnings or the final summary.

#### Scenario: yes flag proceeds without prompting
- **WHEN** a user runs `npx shared-ai uninstall --yes`
- **THEN** the flow deletes the eligible files without asking for confirmation

#### Scenario: dry-run takes precedence over yes
- **WHEN** a user runs `npx shared-ai uninstall --dry-run --yes`
- **THEN** the flow prints the plan, deletes nothing, and exits 0

### Requirement: hash-guarded deletion of overrides
Before deleting a file in the deletion set, the flow SHALL compute the file's sha256 and compare it to the canonical version in the repo. When the file exists but its hash differs from the canonical version, the file SHALL be kept (not deleted) and a warning SHALL be printed identifying it as a project-local override. The comparison is a moment-in-time check against the current repo, not against an install-time snapshot.

#### Scenario: divergent file is kept
- **WHEN** a deletion-set file exists on disk but its content hash differs from the canonical repo version
- **THEN** the file is not deleted, a warning naming it as a local override is printed, and it is counted as kept-as-override

#### Scenario: matching file is deleted
- **WHEN** a deletion-set file exists on disk and its content hash matches the canonical repo version
- **THEN** the file is deleted

### Requirement: idempotency and summary reporting
Re-running uninstall SHALL be safe. A deletion-set path that does not exist on disk SHALL be silently skipped rather than raising an error. After deleting files, the flow SHALL remove now-empty parent directories, walking upward and stopping at (never removing) the editor base directory; a directory that still contains files (e.g. a kept override or unrelated user content) SHALL be left in place. At the end of the run the flow SHALL print a summary reporting the counts of files deleted, kept-as-override, and not-found.

#### Scenario: re-run after a completed uninstall
- **WHEN** a user runs `npx shared-ai uninstall` a second time after the first run deleted the files
- **THEN** the now-missing paths are silently skipped, no error is raised, and the summary reports them as not-found

#### Scenario: empty parent directories are removed
- **WHEN** deleting the files empties a parent directory the installer created
- **THEN** that directory is removed, the walk continues upward while directories are empty, and it stops at the editor base directory without removing the base

#### Scenario: non-empty directory with a kept override is preserved
- **WHEN** a directory still contains a file kept as a project-local override after deletion
- **THEN** that directory is left in place

#### Scenario: summary reports all three counts
- **WHEN** an uninstall run completes
- **THEN** it prints a summary with the number of files deleted, kept-as-override, and not-found

### Requirement: excluded targets are never touched
The uninstall flow SHALL NOT modify the opencode config files (`opencode.json`, `opencode.jsonc`), the per-project `setup` artifacts (`openspec/config.yaml`, `openspec/schemas/sai-workflow/`, and the sandbox kit copies under `sandboxes/`), or any externally-installed global CLI (`openspec`, `@opencode/cli`, `@colbymchenry/codegraph`). No uninstall flag SHALL cause these to be modified. The opencode config files are left exactly as the user defined them: any keys the user has written — including a pre-existing `agent.*` block from a prior install, or any user-owned `agent.explore`/`agent.executor`/`agent.budget` entry that the pre-slice-1 installer had merged — are preserved verbatim. The uninstall flow does not read these files for modification; no merged-key report line, no per-key restoration, and no retroactive agent-key cleanup are performed.

#### Scenario: opencode config is left exactly as the user defined it
- **WHEN** any `uninstall` invocation runs
- **THEN** `opencode.json` and `opencode.jsonc` are not read for modification and not deleted
- **AND** any keys the user has in their config — including pre-existing `agent.*` keys from a prior install — are preserved verbatim
- **AND** the flow does not perform any agent-key cleanup, restoration, or "merged keys" reporting

#### Scenario: per-project setup artifacts are not reversed
- **WHEN** any `uninstall` invocation runs
- **THEN** `openspec/config.yaml`, `openspec/schemas/sai-workflow/`, and the sandbox kit copies under `sandboxes/` are not deleted or modified

#### Scenario: external global CLIs are not uninstalled
- **WHEN** any `uninstall` invocation runs
- **THEN** the flow does not attempt to uninstall or remove `openspec`, `@opencode/cli`, or `@colbymchenry/codegraph`

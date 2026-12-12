# worktree-command-distribution Specification

## Purpose

Distribute the `/sai-worktree` command across both harness wrappers, its shared body, and the installer.

## Requirements

### Requirement: Both harness wrappers ship together

The change SHALL add `commands/claude/sai-worktree.md` and `commands/opencode/sai-worktree.md` together, so neither harness is left without the command. The claude wrapper SHALL include `Fetch @skills/fetch/SKILL.md` as the first line of its command body, before any `Fetch @sai/...` directive; the opencode wrapper SHALL include the distinct opencode fetch path and the `$ARGUMENTS` placement used by opencode wrappers.

#### Scenario: Claude wrapper is thin and fetch-first
- **WHEN** `commands/claude/sai-worktree.md` is read
- **THEN** its frontmatter mirrors the existing wrapper shape and its first body line is `Fetch @skills/fetch/SKILL.md`, followed by the fetch of the shared body file

#### Scenario: opencode wrapper mirrors its harness path
- **WHEN** `commands/opencode/sai-worktree.md` is read
- **THEN** it fetches the shared body via the opencode fetch path and places `$ARGUMENTS` in the opencode wrapper position

### Requirement: Shared slimmed body and instruction

The shared command body SHALL live at `sai/commands/worktree/body.md`, which both worktree wrappers fetch directly. It SHALL open directly with a `<TASK>` block (no Isolation Mode block and no clean-session wrapper line) that loads `sai/policies/public-chat.md`, fetches `sai/policies/verified-precondition-handback.md` only before sending the user to another command because a precondition looks unmet, runs no capability-profile check, fetches `sai/policies/obstacle-escalation.md` when a run stops on an error or an unexpected condition, loads safe-operations as its sole behaviour, and loads the phase instruction plus `sai/policies/remember.md` as instructions, alongside the instruction body at `sai/commands/worktree/instructions.md`. The body carries no budget fetch because the worktree flow dispatches no subagents.

#### Scenario: Body starts with the TASK block

- **WHEN** `sai/commands/worktree/body.md` is read after the change
- **THEN** it begins with the `<TASK>` block and contains no `# Isolation Mode` heading or bullets

#### Scenario: Body loads the safety layer only

- **WHEN** the shared body's `<TASK>` block is read
- **THEN** it loads `@skills/safe-operations/SKILL.md` as its only behaviour and the worktree instruction plus `@sai/policies/remember.md` as instructions, with no `@skills/budget/SKILL.md` fetch
- **AND** its other loads are the public-chat, chat-language, and tool-resolution policies, plus the verified-precondition and obstacle-escalation policies on their conditions

### Requirement: Existing glob projections install the new files

The existing `claude-commands`, `opencode-commands`, `sai-commands`, and `sai-instructions` glob projections SHALL install the new files unchanged.

#### Scenario: Installer projects the new files
- **WHEN** the installer runs against the projections for both harnesses
- **THEN** `commands/claude/sai-worktree.md`, `commands/opencode/sai-worktree.md`, `sai/commands/worktree/body.md`, and `sai/commands/worktree/instructions.md` are all installed without any manifest edit

### Requirement: OpenSpec prerequisites omitted and the omission documented

The `/sai-worktree` command SHALL NOT perform any OpenSpec prerequisite check, because it neither reads nor writes `openspec/` and no command runs one, and `sai/commands/worktree/instructions.md` SHALL state that the command has no OpenSpec prerequisite. The same instruction file SHALL also record that the command runs its whole state machine through `sai/tools/worktree.js` — the `inventory`, `create`, `index`, `remove`, and `delete-branch` sub-commands, always with `--json` and `--cwd` — and that the Create action performs one best-effort, non-fatal post-creation indexing step by printing the pre-announcement returned by `create`, then running `index <worktree-path>` and reporting a single one-line result, which likewise requires no OpenSpec prerequisites.

#### Scenario: Runs in a project without openspec
- **WHEN** the command is invoked in a repository with no `openspec/` directory
- **THEN** it functions normally, listing and managing worktrees, without halting on missing prerequisites

#### Scenario: The exception is documented
- **WHEN** `sai/commands/worktree/instructions.md` is read
- **THEN** it states that the command has no OpenSpec prerequisite, states that the command runs through `sai/tools/worktree.js` with its five sub-commands and the `--json` and `--cwd` flags, and documents the best-effort non-fatal indexing step as a pre-announcement returned by `create` followed by an `index <worktree-path>` call reported by exactly one one-line result whether it succeeds, the binary is absent, or it fails

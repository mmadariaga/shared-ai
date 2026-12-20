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

The shared command body SHALL live at `sai/commands/worktree/body.md`, which both worktree wrappers fetch directly. It SHALL open with its heading and objective (no Isolation Mode block and no clean-session wrapper line), and its header SHALL load `sai/policies/public-chat.md`, fetch `sai/policies/verified-precondition-handback.md` only before sending the user to another command because a precondition looks unmet, run no capability-profile check, fetch `sai/policies/obstacle-escalation.md` when a run stops on an error or an unexpected condition, load safe-operations as its sole behaviour, and load `sai/policies/tool-resolution.md` and `sai/policies/remember.md`. The body carries the selector loop itself; no separate instruction file exists. The body carries no budget fetch because the worktree flow dispatches no subagents.

#### Scenario: Body starts with its heading and objective

- **WHEN** `sai/commands/worktree/body.md` is read after the change
- **THEN** it begins with its `/sai-worktree` heading and header loads, states its objective under `## Goal`, and contains no `# Isolation Mode` heading or bullets

#### Scenario: Body loads the safety layer only

- **WHEN** the shared body's header loads are read
- **THEN** it loads `@skills/safe-operations/SKILL.md` as its only behaviour and `@sai/policies/remember.md`, with no `@skills/budget/SKILL.md` fetch
- **AND** its other loads are the public-chat, chat-language, and tool-resolution policies, plus the verified-precondition and obstacle-escalation policies on their conditions

### Requirement: Existing glob projections install the new files

The existing `claude-commands`, `opencode-commands`, `sai-commands`, and `sai-instructions` glob projections SHALL install the new files unchanged.

#### Scenario: Installer projects the new files
- **WHEN** the installer runs against the projections for both harnesses
- **THEN** `commands/claude/sai-worktree.md`, `commands/opencode/sai-worktree.md`, and `sai/commands/worktree/body.md` are all installed without any manifest edit

### Requirement: OpenSpec prerequisites omitted and the omission documented

The `/sai-worktree` command SHALL NOT perform any OpenSpec prerequisite check, because it neither reads nor writes `openspec/` and no command runs one, and `sai/commands/worktree/body.md` SHALL state that the command has no OpenSpec prerequisite. The same card SHALL also record that the command runs its whole state machine through `sai/tools/worktree.js` — the `inventory`, `create`, `index`, `remove`, and `delete-branch` sub-commands, always with `--json` and `--cwd` — and that the Create action performs one best-effort, non-fatal post-creation indexing step by printing the pre-announcement returned by `create`, then running `index <worktree-path>` and reporting a single one-line result, which likewise requires no OpenSpec prerequisites.

#### Scenario: Runs in a project without openspec
- **WHEN** the command is invoked in a repository with no `openspec/` directory
- **THEN** it functions normally, listing and managing worktrees, without halting on missing prerequisites

#### Scenario: The exception is documented
- **WHEN** `sai/commands/worktree/body.md` is read
- **THEN** it states that the command has no OpenSpec prerequisite, states that the command runs through `sai/tools/worktree.js` with its five sub-commands and the `--json` and `--cwd` flags, and documents the best-effort non-fatal indexing step as a pre-announcement returned by `create` followed by an `index <worktree-path>` call reported by exactly one one-line result whether it succeeds, the binary is absent, or it fails

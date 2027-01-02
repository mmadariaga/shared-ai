# instruction-tool-paths Specification

## Purpose

TBD - created by archiving change agent-can-run-tool-commands. Update Purpose after archive.

## Requirements

### Requirement: Instruction files spell fixed tool commands with the tool path placeholder

An instruction file that tells an agent to run a fixed SAI tool command SHALL name the tool, by its subpath (`sai/tools/<name>`) or by its file name under `sai/tools/`, state that the path is resolved per `tool-resolution.md`, and spell the command as `node <tool-path> ...`. The instruction file MUST NOT spell a repository-relative tool path such as `node sai/tools/...` as a runnable command. The rule SHALL apply identically on Claude Code and opencode.

#### Scenario: Worker card runs a fixed tool command

- **WHEN** an instruction card tells a worker to run a fixed SAI tool command
- **THEN** the card names the tool, states that its path is resolved per `tool-resolution.md`, and spells the command as `node <tool-path> ...`

### Requirement: Installed tool path is resolved before the tool runs

An agent SHALL resolve the `<tool-path>` of a spelled command through the shared resolution rule (`shared-tool-resolution`) before it runs the tool, so a project-local copy is used before the global one. The worker cards that spell such a command SHALL load `sai/policies/tool-resolution.md`, directly or through the common card they follow.

#### Scenario: Tool resolves to the global copy

- **WHEN** a project has only a global installation and an agent runs a corrected tool command
- **THEN** the agent runs the global copy of the tool

#### Scenario: Tool resolves to the project-local copy

- **WHEN** a project has a local installation and an agent runs a corrected tool command on Claude Code or opencode
- **THEN** the agent runs the project-local copy of the tool

#### Scenario: Tool does not resolve

- **WHEN** the resolution finds no installed copy of the tool and no exception that `sai/policies/tool-resolution.md` declares applies
- **THEN** the agent stops and names the tried paths, and does not run the relative path as a fallback

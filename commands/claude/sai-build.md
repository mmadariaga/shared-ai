---
description: Implement a change already planned by /sai-plan, with its specs, design, and tasks under openspec/changes. Run a patching review stage and, optionally, an expert stage, run the full test suite, and squash the work into one local commit.
argument-hint: "[change-name] [--publish [yes|no|draft]] [--parent-branch <branch>] [--expert [no|auto|ask]] [--unattended]"
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Fetch `@sai/commands/build/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: build
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

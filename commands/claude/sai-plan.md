---
description: Plan a new change from a change document crystallized by /sai-explore (pasted or supplied with --document-file and --document-hash) or its published issue URL. Continue an existing change by change name. Produce specs, design, and failing tests in one local commit, with an optional expert pass.
argument-hint: "[--publish [yes|no|draft]] [--expert [no|auto|ask]] [change document | --document-file <path> --document-hash <sha256> | change-name | issue-url] [feedback]"
model: haiku
effort: high
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Fetch `@sai/commands/plan/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: plan
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

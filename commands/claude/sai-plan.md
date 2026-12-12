---
description: Plan a change in one run — specs then design from a change document, each checked, with an optional expert agent to finish the whole plan before the local commit.
argument-hint: "[change document | --document-file <path> --document-hash <sha256> | change-name | issue-url] [--publish [yes|no|draft]] [--build-publish <yes|no|draft>] [--expert [no|auto|ask]]"
model: haiku
effort: high
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/commands/plan/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: plan
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

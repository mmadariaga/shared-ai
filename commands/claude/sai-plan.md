---
description: Plan a change in one run — the spec segment then the design segment from a change document, each segment checked, the whole plan reviewed once and committed locally, with no stop between segments.
argument-hint: "[change document | --document-file <path> --document-hash <sha256> | change-name | issue-url] [--publish [yes|no|draft]] [--build-publish <yes|no|draft>] [--expert-review [no|auto|ask]]"
model: sonnet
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

---
description: Build a change in one run — the implement segment then the review segment, closing with a findings summary for you to triage (commits pre-authorized, no stop between segments). Accepts --publish [yes|no|draft], --parent-branch <branch>, --expert-review [no|auto|ask].
argument-hint: "[change-name] [--publish [yes|no|draft]] [--parent-branch <branch>] [--expert-review [no|auto|ask]]"
model: opus
effort: medium
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/commands/build/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: build
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

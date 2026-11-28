---
description: Reconstruct proposal.md and capability specs from an already-implemented diff, for a change that skipped the SAI workflow.
model: opencode-go/deepseek-v4.1-flash#high
subtask: false
---
Fetch @~/.config/opencode/skills/fetch/SKILL.md before you continue.
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/commands/backfill/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: backfill
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

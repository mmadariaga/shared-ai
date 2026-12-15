---
description: Find obsolete ADRs, DDRs, specs, and the instruction passages that still apply them; back each with evidence and archive only the candidates you confirm. No OpenSpec prerequisite.
model: opus
effort: medium
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/commands/retire-docs/body.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: retire-docs
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

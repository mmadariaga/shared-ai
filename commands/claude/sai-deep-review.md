---
description: Review a change, run the security / performance / accessibility audits you select at its start that the review finds relevant, and fix the findings the Assessment keeps through the implement segment, ending in one local commit. Accepts --full, --path <dir>, --tier <tier>, --runtime, --url <url>, --parent-branch <branch>, --expert-review [no|auto|ask], --unattended.
argument-hint: "[change-name] [optional: --full | --path <dir>] [optional: --tier backend|frontend|db|queue] [optional: --runtime] [optional: --url <url>] [optional: --parent-branch <branch>] [optional: --expert-review [no|auto|ask]] [optional: --unattended]"
model: opus
effort: medium
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/commands/deep-review/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: deep-review
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

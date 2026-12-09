---
description: Review a change, run the security / performance / accessibility audits the review recommends, and fix the findings the expert Assessment keeps through the implement segment, with no human in the loop, ending in one local commit. Accepts --full, --path <dir>, --tier <tier>, --runtime, --url <url>, --parent-branch <branch>, --expert-review [no|auto|ask], --unattended.
model: opencode-go/deepseek-v4.1-flash#high
subtask: false
---
Fetch @~/.config/opencode/skills/fetch/SKILL.md before you continue.
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/commands/deep-review/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: deep-review
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

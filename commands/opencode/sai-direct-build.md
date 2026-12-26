---
description: Build one change from a change document crystallized by /sai-explore (pasted or supplied with --document-file and --document-hash) or its published issue URL. A change name alone is insufficient. Use /sai-build for a planned change. Accepts --publish yes|no, --expert [no|auto|ask], and --unattended, which asks no question.
model: opencode-go/deepseek-v4.1-flash#max
subtask: false
---
Fetch @~/.config/opencode/skills/fetch/SKILL.md before you continue.
Fetch `@sai/commands/direct-build/coordinator.md` and follow it exactly, forwarding the InvocationEnvelope block below.

InvocationEnvelope:
  command_name: direct-build
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

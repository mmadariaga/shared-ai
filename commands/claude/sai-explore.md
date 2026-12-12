---
description: Think through an idea, problem, or requirement with a read-only partner until it settles into a change document, then plan it, build it unattended, or hand it off manually. Pass a change name to explore an existing change, or an issue URL to start from that issue.
argument-hint: "[optional: change-name, topic, or issue URL]"
model: haiku
effort: high
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Fetch `@sai/commands/explore/body.md` and follow it exactly, forwarding the InvocationEnvelope block below.

Session id: ${CLAUDE_SESSION_ID}

InvocationEnvelope:
  command_name: explore
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

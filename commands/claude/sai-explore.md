---
description: Think through an idea, problem, or requirement with a read-only partner until it settles into a change document, then hand it off to /sai-plan or /sai-direct-build, or publish it to the backlog. Pass a change name to explore an existing change, or an issue URL to start from that issue.
argument-hint: "[optional: change-name, topic, or issue URL]"
model: sonnet
effort: medium
allowed-tools: {{capabilityAllowedTools}}
---
Fetch `@skills/fetch/SKILL.md`
Fetch `@sai/commands/explore/body.md` and follow it exactly, forwarding the InvocationEnvelope block below.

Session id: ${CLAUDE_SESSION_ID}

InvocationEnvelope:
  command_name: explore
  arguments_value: $ARGUMENTS

<!-- User customizations below this line -->

---
description: Execute-only command runner on a cheap model. Runs the named commands, or the narrowest one for a stated goal (tests, builds, linters, git), and returns a low-output report of exit codes and failures. Use it for verbose CLI commands whose output you need only as a result or a small subset; run short commands on your own shell when you need their full output. Fixes stay with the caller.
mode: subagent
model: opencode-go/deepseek-v4.1-flash
variant: high
permissions:
{{capabilityPermissions}}
---

Fetch @~/.config/opencode/skills/fetch/SKILL.md before you continue.
Required capability profile: {{capabilityProfile}}.
Fetch `@sai/policies/tool-access.md`; check access after task disclosure.
Fetch `@sai/policies/executor-agent.md`

<!-- User customizations below this line -->

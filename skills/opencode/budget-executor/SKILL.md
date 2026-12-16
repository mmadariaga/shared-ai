---
name: budget-executor
description: >
  Binds "executor subagent" to the OpenCode budget-executor agent keyword. Model resolved via the budget-executor agent file's model frontmatter (installed under ~/.config/opencode/agents/budget-executor.md) — not hardcoded in here. Enforces execute-only, minimal-output, structured-failure-report discipline.
  TRIGGER when: "budget executor", "cheap executor", "budget mode", "cheap mode", "low-cost mode", "low cost mode", "economy mode"
license: MIT
compatibility: opencode
metadata:
  author: Mikel Madariaga
  version: "1.0"
---

## OpenCode Binding

- **Agent keyword**: `budget-executor` (lowercase)
- **Tool-call cap**: none.

## Spawn prompt

Give the executor the exact command(s) to run, in order, and the output you need back. A goal without a command also works: the executor then picks the narrowest command that meets it. Either way it runs and reports; diagnosis and fixes stay with you.

A report without a final result for a requested command (`pending`, `running`, or no entry) is an obstacle under `sai/policies/obstacle-escalation.md`: read the result from the evidence the report names, such as its output log, or dispatch again, and do not wait for a later message from that executor.

## Report delivery

Every message opens with two lines, `--report-dir <dir>` and `--report-file <name>`: the agent saves its result into that file and ends its turn with a closing line, and you read the file directly. The directory, the missing-file retry, and the close follow `@sai/policies/subagent-coordinator.md` § Budget helpers.

Before dispatching, continuing, or disposing this agent, resolve `sai/policies/subagent-coordinator.md` with the fetch tool in path mode and read § Budget helpers, § Continue, and § Dispose, unless that policy is already in context.

## Dispatch mode

Dispatch in the background only from a main agent, routed SAI coordinator, or routed SAI worker whose lifetime outlives the child: `subagent(agent: "budget-executor", description: "budget-executor", prompt: <prompt>, background: true)`. Capture the returned `sessionID` and await the completion notification on the dispatcher's own turn, matching each notification to its subagent by `sessionID` when several run at once; never sleep or poll. A continuation passes the same `agent` plus the captured `sessionID` and `background: true`, only after the previous notification has arrived, and only with that call: when its result names another session, stop that session (`sai/tools/dispose.js --worker opencode,<that session> --cwd <project-root>`) and resend once to the captured `sessionID`; a second time is a failed helper dispatch.

## Model resolution

The model for `budget-executor` subagents is controlled by the `model` frontmatter of the budget-executor agent file (`~/.config/opencode/agents/budget-executor.md`), seeded by the installer under the `tunable-seed` lifecycle. This file contains no hardcoded model identifier.

## Warming and dispose

Before dispatching, continuing, or disposing this agent, Fetch? `@sai/policies/cache-warming.md` when the policy is not already in context.

The executor never arms, so it is never sent the warming switch. The coordinator still disposes it after its report, as `@sai/policies/subagent-coordinator.md` § Dispose says.

## Cost model

This subagent runs on a commodity model; the `model` frontmatter named under Model resolution is the only lever on the cost of delegation.

- **Cost:** command running and bulk command output are processed at a cheaper per-token rate than the caller's model.
- **Context hygiene:** the subagent starts with a clean context and returns only its per-command report, so long-running or verbose commands keep their output out of the caller's context.

---
name: budget-executor
description: >
  Binds "executor subagent" to Claude Code subagent dispatch routed through the budget-executor agent file. Enforces execute-only, minimal-output, structured-failure-report discipline. Claude Code only — NOT compatible with opencode.
  TRIGGER when: "budget executor", "cheap executor", "budget mode", "cheap mode", "low-cost mode", "low cost mode", "economy mode"
license: MIT
compatibility: claude
metadata:
  author: Mikel Madariaga
  version: "1.0"
---

## Subagent binding

"executor subagent" → `Agent(subagent_type: budget-executor, run_in_background: true, prompt: <prompt>)`.

## Opencode routing

Before dispatching, continuing, or disposing this agent, Fetch? `@sai/policies/opencode-dispatch.md` when the policy is not already in context.

Before every creation of this agent, run the route query of that policy (§ Route). The query reads the agent file, so never decide the route yourself. It answers `claude`, and the `Agent` call above creates the agent, or `opencode`, and the policy creates, continues, and disposes the agent instead of that call.

## Model resolution

The subagent model is controlled by the `model` frontmatter of the resolved `budget-executor.md` agent file: `.claude/agents/budget-executor.md` takes precedence over `~/.claude/agents/budget-executor.md`. Do not pass a per-spawn model parameter.

## Dispatch mode

Dispatch in the background only from a main agent, routed SAI coordinator, or routed SAI worker whose lifetime outlives the child. Capture the returned agent ID and await the handback on the dispatcher's own turn, matching each reply to its subagent by task ID when several run at once; never sleep or poll. Send a continuation (`SendMessage` to the captured agent ID) only after the agent's `completed` task notification, and only with that call: when its result names another agent, stop that agent with `TaskStop` and resend once to the captured agent ID; a second time is a failed helper dispatch.

## Spawn prompt

Give the executor the exact command(s) to run, in order, and the output you need back. A goal without a command also works: the executor then picks the narrowest command that meets it. Either way it runs and reports; diagnosis and fixes stay with you.

A report without a final result for a requested command (`pending`, `running`, or no entry) is an obstacle under `sai/policies/obstacle-escalation.md`: read the result from the evidence the report names, such as its output log, or dispatch again, and do not wait for a later message from that executor.

## Report delivery

Every message opens with two lines, `--report-dir <dir>` and `--report-file <name>`: the agent saves its result into that file and ends its turn with a closing line, and you read the file directly. The directory, the missing-file retry, and the close follow `@sai/policies/subagent-coordinator.md` § Budget helpers.

Before dispatching, continuing, or disposing this agent, resolve `sai/policies/subagent-coordinator.md` with the fetch tool in path mode and read § Budget helpers, § Continue, and § Dispose, unless that policy is already in context.

## Warming and dispose

Before dispatching, continuing, or disposing this agent, Fetch? `@sai/policies/cache-warming.md` when the policy is not already in context.

The executor never arms, so it is never sent the warming switch. The coordinator still disposes it after its report, as `@sai/policies/subagent-coordinator.md` § Dispose says.

## Execution contract

The agent fetches `@sai/policies/executor-agent.md`, which owns exact-command execution, narrow low-output command choice, parallel independent commands, no self-correction, structured failure reporting, and the raw-output boundary. There is no tool-call cap.

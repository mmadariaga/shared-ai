---
name: budget-subagent
description: >
  Binds "task subagent" to Claude Code subagent dispatch routed through the budget-subagent agent file. Cost-controlled general-purpose task delegation with a structured completion report and single-task scope. Claude Code only — NOT compatible with opencode.
  TRIGGER when: "budget subagent", "cheap subagent", "budget task", "cheap task", "budget mode", "cheap mode", "low-cost mode", "economy mode"
license: MIT
compatibility: claude
metadata:
  author: Mikel Madariaga
  version: "1.0"
---

## Subagent binding

"task subagent" → `Agent(subagent_type: budget-subagent, run_in_background: true, prompt: <prompt>)`.

## Opencode routing

Before dispatching, continuing, or disposing this agent, Fetch? `@sai/policies/opencode-dispatch.md` when the policy is not already in context.

Before every creation of this agent, run the route query of that policy (§ Route). The query reads the agent file, so never decide the route yourself. It answers `claude`, and the `Agent` call above creates the agent, or `opencode`, and the policy creates, continues, and disposes the agent instead of that call.

## Model resolution

The subagent model is controlled by the `model` frontmatter of the resolved `budget-subagent.md` agent file: `.claude/agents/budget-subagent.md` takes precedence over `~/.claude/agents/budget-subagent.md`. Do not pass a per-spawn model parameter.

## Dispatch mode

Dispatch in the background only from a main agent, routed SAI coordinator, or routed SAI worker whose lifetime outlives the child. Capture the returned agent ID and await the handback on the dispatcher's own turn, matching each reply to its subagent by task ID when several run at once; never sleep or poll. Send a continuation (`SendMessage` to the captured agent ID) only after the agent's `completed` task notification, and only with that call: when its result names another agent, stop that agent with `TaskStop` and resend once to the captured agent ID; a second time is a failed helper dispatch.

## Spawn prompt

Give one task per spawn: what to do, the files or area it covers, and, when you need a specific result, the exact shape to return. Without a shape the subagent returns its structured completion report. Split independent tasks into separate spawns.

## Report delivery

Every message opens with two lines, `--report-dir <dir>` and `--report-file <name>`: the agent saves its result into that file and ends its turn with a closing line, and you read the file directly. The directory, the missing-file retry, and the close follow `@sai/policies/subagent-coordinator.md` § Budget helpers.

Before dispatching, continuing, or disposing this agent, resolve `sai/policies/subagent-coordinator.md` with the fetch tool in path mode and read § Budget helpers, § Continue, and § Dispose, unless that policy is already in context.

## Warming and dispose

Before dispatching, continuing, or disposing this agent, Fetch? `@sai/policies/cache-warming.md` when the policy is not already in context.

A one-shot task message carries no warming switch, because the coordinator disposes the helper after its result, as `@sai/policies/subagent-coordinator.md` § Dispose says. When the card you follow continues the subagent with further messages, end each message with the warming switch of `@sai/policies/cache-warming.md` only when you dispose the subagent (a coordinator or the `/sai-explore` main session), per § The switch of that policy.

## Task contract

The agent fetches `@sai/policies/budget-agent.md`, which owns single-task scope, the result shape (the task's own when it defines one, else the structured completion report), bounded output, permission-block aborts, the completion criterion (result achieved or call cap reached, reporting what was tried), and the approximately 30-call soft limit.

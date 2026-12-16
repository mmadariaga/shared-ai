---
name: budget-explorer
description: >
  Binds "cheap research subagent" to Claude Code subagent dispatch routed through the budget-explorer agent file. Read-only research and lookup with a 40 tool calls ceiling and output-contract discipline; multi-step synthesis stays with the main agent.
  TRIGGER when: "budget explorer", "cheap explorer", "budget mode", "cheap mode", "low-cost mode", "low cost mode", "economy mode"
license: MIT
compatibility: claude
metadata:
  author: Mikel Madariaga
  version: "1.0"
---

## Subagent binding

"cheap research subagent" → `Agent(subagent_type: budget-explorer, run_in_background: true, prompt: <prompt>)`.

## Opencode routing

Before every creation of this agent, open its directory (`subagent-coordinator.md` § Budget helpers) with `--harness claude --agent budget-explorer --cwd <project-root>` added, beside `--parent <worker dir>` when a worker dispatches it. The call reads the agent file, so never decide the route yourself; print its `notice` once, as one visible message. A dispatcher handed the directory instead (Plan's research directory) opens none and asks the same route with `node <dispatch-path> route --agent budget-explorer --cwd <project-root>`, `<dispatch-path>` being `sai/tools/opencode-dispatch.js` resolved per `@sai/policies/tool-resolution.md`. On `claude`, the `Agent` call above creates the agent; on `opencode`, Fetch? `@sai/policies/opencode-dispatch.md`, which creates, continues, and disposes the agent instead of that call.

## Model resolution

The subagent model is controlled by the `model` frontmatter of the resolved `budget-explorer.md` agent file: `.claude/agents/budget-explorer.md` takes precedence over `~/.claude/agents/budget-explorer.md`. Do not pass a per-spawn model parameter.

## Dispatch mode

Dispatch in the background only from a main agent, routed SAI coordinator, or routed SAI worker whose lifetime outlives the child. Capture the returned agent ID and await the handback on the dispatcher's own turn, matching each reply to its subagent by task ID when several run at once; never sleep or poll. Send a continuation (`SendMessage` to the captured agent ID) only after the agent's `completed` task notification, and only with that call: when its result names another agent, stop that agent with `TaskStop` and resend once to the captured agent ID; a second time is a failed helper dispatch.

## Task boundary

Use this agent for bounded read-only lookup, research, and documentation reads. Multi-step synthesis and cross-file reasoning stay with the caller: the main agent, coordinator, or worker that dispatched it.

## Spawn prompt

Every spawn prompt states the **goal** and the **output contract**: exact response fields, a hard word-or-line length cap, and the raw-content rule (`no raw file contents`, or bounded verbatim excerpts when an audit needs them). State what to find, not how: a spawn prompt MUST NOT prescribe a research tool, a procedure, a numbered sequence of steps, or a method, because the tool-preference ladder of `sai/policies/explore-agent.md`, which the explorer loads itself, governs tool choice whatever the prompt says.

Before dispatching, continuing, or disposing this agent, resolve `sai/policies/subagent-coordinator.md` with the fetch tool in path mode and read § Budget helpers, § Continue, and § Dispose, unless that policy is already in context.

## Warming and dispose

A dispatcher that disposes this agent (a coordinator or a main session) resolves `sai/policies/cache-warming.md` with the fetch tool in path mode and reads § The switch, as the worker binding does; a worker that dispatches it sends no switch and reads nothing.

A coordinator keeps one live explorer for its whole run and reuses it for its sequential searches, each later search being a continuation on the same handle; parallel searches start additional explorers. The warming switch of `@sai/policies/cache-warming.md` § The switch is added to the task message and every continuation only by a dispatcher that disposes the explorer (a coordinator or the `/sai-explore` main session): the explorer then arms after each result and stays warm between searches until it is disposed. The disposing dispatcher disposes the explorer as `@sai/policies/subagent-coordinator.md` § Dispose says: not between searches, and at the route start or end, on abandon or stop, and at run close.

## Tool-call ceiling

At most 40 tool calls per execution segment: the spawn and every continuation each get their own 40. A caller may declare a smaller cap for one dispatch. When a task needs more, open another segment or spawn another bounded explorer instead of raising the ceiling.

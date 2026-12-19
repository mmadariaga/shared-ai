---
name: budget-explorer
description: >
  Binds cheap research subagent to the opencode budget-explorer agent keyword. Model resolved via the budget-explorer agent file's model frontmatter (installed under ~/.config/opencode/agents/budget-explorer.md) — not hardcoded in here.
  TRIGGER when: "budget explorer", "cheap explorer", "budget mode", "cheap mode", "low-cost mode", "low cost mode", "economy mode"
license: MIT
compatibility: opencode
metadata:
  author: Mikel Madariaga
  version: "1.0"
---

## Subagent binding

"cheap research subagent" → `budget-explorer` (lowercase) when invoked as an OpenCode agent keyword.

## Spawn prompt

Every spawn prompt states the **goal** and the **output contract**: exact response fields, a hard word-or-line length cap, and the raw-content rule (`no raw file contents`, or bounded verbatim excerpts when an audit needs them). State what to find, not how: a spawn prompt MUST NOT prescribe a research tool, a procedure, a numbered sequence of steps, or a method, because the tool-preference ladder of `sai/policies/explore-agent.md`, which the explorer loads itself, governs tool choice whatever the prompt says.

Before dispatching, continuing, or disposing this agent, resolve `sai/policies/subagent-coordinator.md` with the fetch tool in path mode and read § Budget helpers, § Continue, and § Dispose, unless that policy is already in context.

## Dispatch mode

Dispatch in the background only from a main agent, routed SAI coordinator, or routed SAI worker whose lifetime outlives the child: `subagent(agent: "budget-explorer", description: "budget-explorer", prompt: <prompt>, background: true)`. Capture the returned `sessionID` and await the completion notification on the dispatcher's own turn, matching each notification to its subagent by `sessionID` when several run at once; never sleep or poll. A continuation passes the same `agent` plus the captured `sessionID` and `background: true`, only after the previous notification has arrived, and only with that call: when its result names another session, stop that session (`sai/tools/dispose.js --worker opencode,<that session> --cwd <project-root>`) and resend once to the captured `sessionID`; a second time is a failed helper dispatch.

## Model resolution

The model for `budget-explorer` subagents is controlled by the `model` frontmatter of the budget-explorer agent file (`~/.config/opencode/agents/budget-explorer.md`), seeded by the installer under the `tunable-seed` lifecycle. This file contains no hardcoded model identifier.

## Cost model

This subagent runs on a commodity model. Its tier is controlled by the `model` frontmatter of the budget-explorer agent file (`~/.config/opencode/agents/budget-explorer.md`) — that setting is the only lever to change the cost of delegation.

**Why delegate:**
- **Cost:** Bulk I/O (reads, searches, and documentation lookup) is processed at a cheaper per-token rate than the main agent's model.
- **Context hygiene:** The subagent starts with a clean context — no task instructions or conversation history — and returns only a structured summary, keeping the main agent's reasoning context uncontaminated.

**When to use:**
- Use `budget-explorer` for read-only lookups, searches, and documentation reads that fit the caller-declared output contract. Reserve synthesis and judgment for the main agent.

## Warming and dispose

A dispatcher that disposes this agent (a coordinator or a main session) resolves `sai/policies/cache-warming.md` with the fetch tool in path mode and reads § The switch, as the worker binding does; a worker that dispatches it sends no switch and reads nothing.

Sequential searches continue the one live explorer of `subagent-coordinator.md` § Budget helpers; parallel searches start additional explorers.

## Tool-call ceiling

At most 40 tool calls per execution segment: the spawn and every continuation each get their own 40. A caller may declare a smaller cap for one dispatch. When a task needs more, open another segment or spawn another bounded explorer instead of raising the ceiling.

# `budget-subagent`

| | |
|---|---|
| Kind | Budget subagent (single task) |
| Size | Always loaded: 8.3k; with every on-demand file: 8.3k. |
| Agent file | `agents/{harness}/budget-subagent.md` → `sai/policies/budget-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-subagent/SKILL.md`, loaded through [budget](../skills/budget.md) |

## Role

Carries out exactly one well-scoped task (edits, file operations, searches) and
returns a structured completion report. Improvements it notices stay with the
caller. One-shot: disposed after its result.

## Flow

**Prompts:** Always loaded: 5.8k; with every on-demand file: 5.8k.

```mermaid
flowchart TD
    subgraph BS["budget-subagent SKILL.md (3.8k)"]
        SP["§ Spawn prompt<br/>--report-dir + one task + optional result shape"]
    end
    SP --> DO
    subgraph BA["policies/budget-agent.md (2.0k)"]
        DO["Do the task"] --> ST{"§ Stopping"}
        ST -->|"result achieved"| OK["success"]
        ST -->|"≈30 tool calls, part done"| PA["partial"]
        ST -->|"permission block / nothing done"| FA["failed"]
        OK & PA & FA --> RS["§ Result shape<br/>status · actions_taken · failures · output"]
    end
```

## Callers

[`sai-2-design-worker`](sai-2-design-worker.md) and every card that loads the
[budget](../skills/budget.md) skill; in the explore scope, the
[plan coordinator](../coordinators/sai-plan.md) may dispatch it.

## Load tree

Root: `agents/claude/budget-subagent.md`, installed as `agents/budget-subagent.md`. Always loaded: 8.3k; with every on-demand file: 8.3k.

Raw `fetch.js` output:

```text
agents/budget-subagent.md  (0.5k)
  [skill] fetch
  sai/policies/subagent-worker.md  (3.0k)
    sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/budget-agent.md  (2.0k)
```

```mermaid
flowchart LR
    N0["agents/budget-subagent.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/subagent-worker.md (3.0k)<br/>save a report and end the turn"]
        N3["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N4["policies/budget-agent.md (2.0k)<br/>single-task contract"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |

# `budget-subagent`

| | |
|---|---|
| Kind | Budget subagent (single task) |
| Agent file | `agents/{harness}/budget-subagent.md` → `sai/policies/budget-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-subagent/SKILL.md`, loaded through [budget](../skills/budget.md) |

## Role

Carries out exactly one well-scoped task (edits, file operations, searches) and
returns a structured completion report. Improvements it notices stay with the
caller. One-shot: disposed after its result.

## Flow

```mermaid
flowchart TD
    subgraph BS["budget-subagent SKILL.md"]
        SP["§ Spawn prompt<br/>--report-dir + one task + optional result shape"]
    end
    SP --> DO
    subgraph BA["policies/budget-agent.md"]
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

```text
sai/policies/budget-agent.md  (2.2k)
  sai/policies/worker-report-transport.md  (12.1k)
    sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/worker-report-budget.md  (5.3k)
```

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |

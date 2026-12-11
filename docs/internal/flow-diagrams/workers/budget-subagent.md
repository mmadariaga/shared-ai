# `budget-subagent`

| | |
|---|---|
| Kind | Budget subagent (single task) |
| Size | Always loaded: 38.9k; with every on-demand file: 83.8k. |
| Agent file | `agents/{harness}/budget-subagent.md` → `sai/policies/budget-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-subagent/SKILL.md`, loaded through [budget](../skills/budget.md) |

## Role

Carries out exactly one well-scoped task (edits, file operations, searches) and
returns a structured completion report. Improvements it notices stay with the
caller. One-shot: disposed after its result.

## Flow

**Prompts:** Always loaded: 72.2k; with every on-demand file: 117.1k.

```mermaid
flowchart TD
    subgraph BS["budget-subagent SKILL.md (4.0k)"]
        SP["§ Spawn prompt<br/>--report-dir + one task + optional result shape"]
    end
    SP --> DO
    subgraph BA["policies/budget-agent.md (2.2k)"]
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

Root: `agents/claude/budget-subagent.md`, installed as `agents/budget-subagent.md`. Always loaded: 38.9k; with every on-demand file: 83.8k.

Raw `fetch.js` output:

```text
agents/budget-subagent.md  (0.6k)
  [skill] fetch
  sai/policies/tool-access.md  (4.2k)
  sai/policies/worker-lifecycle.md  (17.1k)
  sai/policies/budget-agent.md  (2.2k)
    sai/policies/worker-report-transport.md  (12.1k)
      sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.5k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.3k)
```

```mermaid
flowchart LR
    N0["agents/budget-subagent.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/tool-access.md (4.2k)<br/>capability profile check"]
        N3["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N4["policies/budget-agent.md (2.2k)<br/>single-task contract"]
        N5["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N6["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N8["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N9["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N10["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N11["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
    end
    N0 --> N1
    N0 --> N2
    N0 --> N3
    N0 --> N4
    N4 --> N5
    N5 --> N6
    N5 -.->|"progress report to a step machine"| N7
    N7 --> N8
    N5 -.->|"saving a report as a routed worker"| N9
    N5 -.->|"subagent operation or report receipt"| N10
    N5 -.->|"dispatching a budget agent"| N11
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N10,N11 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |

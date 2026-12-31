# `budget-subagent`

| | |
|---|---|
| Kind | Budget subagent (single task) |
| Size | Always loaded: 8.7k; with every on-demand file: 8.7k. |
| Agent file | `agents/{harness}/budget-subagent.md` → `sai/policies/budget-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-subagent/SKILL.md`, loaded through [budget](../skills/budget.md) or directly |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Carries out exactly one well-scoped task (edits, file operations, searches) and
returns a structured completion report. Improvements it notices stay with the
caller. One-shot: disposed after its result.

## Flow

**Prompts:** Always loaded: 4.8k; with every on-demand file: 4.8k.

```mermaid
flowchart TD
    subgraph BS["budget-subagent SKILL.md (3.1k)"]
        SP["§ Spawn prompt<br/>--report-dir + one task + optional result shape"]
    end
    SP --> DO
    subgraph BA["policies/budget-agent.md (1.7k)"]
        DO["Do the task"] --> ST{"§ Stopping"}
        ST -->|"result achieved"| OK["success"]
        ST -->|"≈30 tool calls, part done"| PA["partial"]
        ST -->|"permission block / nothing done"| FA["failed"]
        OK & PA & FA --> RS["§ Result shape<br/>status · actions_taken · failures · output"]
    end
```

The agent file opens with the bootstrap: it loads the `fetch` skill alone (on
opencode it also checks the `opencode` identity), runs its `fetch.js`, and reads
the paths it prints. When any of these fails, the agent reports the error and
stops before this flow.

> **Links:** [fetch](../skills/fetch.md)

## Callers

[`/sai-retire-docs`](../commands/sai-retire-docs.md), and the cards that load the
[budget](../skills/budget.md) skill: the [spec segment](../coordinators/plan-spec-segment.md),
the [design segment](../coordinators/plan-design-segment.md), and
[`sai-2-design-worker`](sai-2-design-worker.md).

## Load tree

Root: `agents/claude/budget-subagent.md`, installed as `agents/budget-subagent.md`. Always loaded: 8.7k; with every on-demand file: 8.7k.

Raw `fetch.js` output:

```text
agents/budget-subagent.md  (1.2k)
  [skill] fetch
  sai/policies/budget-agent.md  (1.7k)
    sai/policies/subagent-worker.md  (4.2k)
      sai/policies/tool-source.md  (1.6k)
```

```mermaid
flowchart LR
    N0["agents/budget-subagent.md (1.2k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/budget-agent.md (1.7k)<br/>single-task contract"]
        N3["policies/subagent-worker.md (4.2k)<br/>save a report and end the turn"]
        N4["policies/tool-source.md (1.6k)"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N3 --> N4
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |

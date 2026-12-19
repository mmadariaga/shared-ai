# `budget` skill (and `budget-ro`)

| | |
|---|---|
| Kind | Skill (router to binding skills) |
| Size | Always loaded: 0.5k; with every on-demand file: 0.5k. |
| Sources | `skills/universal/budget/SKILL.md`, `skills/universal/budget-ro/SKILL.md` |
| Binding skills | `skills/{claude,opencode}/budget-{explorer,executor,subagent}/SKILL.md` |

## Role

**Prompts:** Always loaded: 1.1k; with every on-demand file: 1.1k.

Loads the bindings that tell a card how to dispatch the three cheap subagents.
`budget-ro` is the read-only variant: the explorer binding plus the language
contract. Each binding skill is documented on its agent's page.

```mermaid
flowchart LR
    B["budget<br/>skills/budget/SKILL.md (0.5k)"] --> BE[["🔗 budget-explorer binding"]]
    B --> BX[["🔗 budget-executor binding"]]
    B --> BS[["🔗 budget-subagent binding"]]
    R["budget-ro<br/>skills/budget-ro/SKILL.md (0.6k)"] --> BE
    R --> TL[["🔗 token-efficient-languages"]]
```

> **Links:** [budget-explorer](../workers/budget-explorer.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-subagent](../workers/budget-subagent.md) ·
> [token-efficient-languages](token-efficient-languages.md)

## Callers

| Caller | Variant |
|---|---|
| [`/sai-explore`](../commands/sai-explore.md) § Behaviors | `budget-explorer` binding; `budget-executor` at the first command batch |
| [spec segment](../coordinators/plan-spec-segment.md), [design segment](../coordinators/plan-design-segment.md) | `budget` |
| [`sai-2-design-worker`](../workers/sai-2-design-worker.md), [`sai-backfill-worker`](../workers/sai-backfill-worker.md) | `budget` |
| [`sai-1-spec-proposal-worker`](../workers/sai-1-spec-proposal-worker.md) | `budget-ro` |
| [Direct Build coordinator](../coordinators/explore-direct-build.md) | `budget-executor` binding only |
| [implement segment](../coordinators/implement-segment.md) | `budget-executor` and `budget-explorer` bindings |
| [`sai-4-review-worker`](../workers/sai-4-review-worker.md), [`sai-5-security-worker`](../workers/sai-5-security-worker.md), [`sai-6-performance-worker`](../workers/sai-6-performance-worker.md), [`sai-7-accessibility-worker`](../workers/sai-7-accessibility-worker.md) | `budget-ro` (their `steps/common.md`) |

## Load tree

Root: `skills/universal/budget/SKILL.md`, installed as `skills/budget/SKILL.md`. Always loaded: 0.5k; with every on-demand file: 0.5k.

Raw `fetch.js` output:

```text
skills/budget/SKILL.md  (0.5k)
  [skill] budget-explorer
  [skill] budget-executor
  [skill] budget-subagent
```

```mermaid
flowchart LR
    N0["skills/budget/SKILL.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 budget-explorer skill"]
        N2["🔗 budget-executor skill"]
        N3["🔗 budget-subagent skill"]
    end
    N0 --> N1
    N0 --> N2
    N0 --> N3
```

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [budget-subagent](../workers/budget-subagent.md)

## Links

| Node | Page |
|---|---|
| `budget-explorer` | [workers/budget-explorer.md](../workers/budget-explorer.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| `budget-subagent` | [workers/budget-subagent.md](../workers/budget-subagent.md) |
| `token-efficient-languages` | [skills/token-efficient-languages.md](token-efficient-languages.md) |

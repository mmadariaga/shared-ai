# `budget` skill (and `budget-ro`)

| | |
|---|---|
| Kind | Skill (router to binding skills) |
| Sources | `skills/universal/budget/SKILL.md`, `skills/universal/budget-ro/SKILL.md` |
| Binding skills | `skills/{claude,opencode}/budget-{explorer,executor,subagent}/SKILL.md` |

## Role

Loads the bindings that tell a card how to dispatch the three cheap subagents.
`budget-ro` is the read-only variant: the explorer binding plus the language
contract. Each binding skill is documented on its agent's page.

```mermaid
flowchart LR
    B["budget"] --> BE[["🔗 budget-explorer binding"]]
    B --> BX[["🔗 budget-executor binding"]]
    B --> BS[["🔗 budget-subagent binding"]]
    R["budget-ro"] --> BE
    R --> TL[["🔗 token-efficient-languages"]]
```

> **Links:** [budget-explorer](../workers/budget-explorer.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-subagent](../workers/budget-subagent.md) ·
> [token-efficient-languages](token-efficient-languages.md)

## Callers

| Caller | Variant |
|---|---|
| [`/sai-explore`](../commands/sai-explore.md) § Behaviors | `budget` |
| [spec segment](../coordinators/plan-spec-segment.md), [design segment](../coordinators/plan-design-segment.md) | `budget` |
| [`sai-2-design-worker`](../workers/sai-2-design-worker.md), [`sai-backfill-worker`](../workers/sai-backfill-worker.md) | `budget` |
| [`sai-1-spec-proposal-worker`](../workers/sai-1-spec-proposal-worker.md) | `budget-ro` |
| [Direct Build coordinator](../coordinators/explore-direct-build.md) | `budget-executor` binding only |

## Load tree

Root: `skills/universal/budget/SKILL.md`, installed as `skills/budget/SKILL.md`. Always loaded: 0.6k; with every on-demand file: 0.6k.

```mermaid
flowchart LR
    N0["skills/budget/SKILL.md (0.6k)"]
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

<details><summary>Generated tree (<code>fetch.js</code>)</summary>

```text
skills/budget/SKILL.md  (0.6k)
  [skill] budget-explorer
  [skill] budget-executor
  [skill] budget-subagent
```

</details>

## Links

| Node | Page |
|---|---|
| `budget-explorer` | [workers/budget-explorer.md](../workers/budget-explorer.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| `budget-subagent` | [workers/budget-subagent.md](../workers/budget-subagent.md) |
| `token-efficient-languages` | [skills/token-efficient-languages.md](token-efficient-languages.md) |

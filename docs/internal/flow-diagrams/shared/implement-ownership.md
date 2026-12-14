# Shared Implement ownership conflict

| | |
|---|---|
| Kind | Shared policy flow |
| Size | Always loaded: 1.1k; with every on-demand file: 1.1k. |
| Source | `sai/policies/implement-ownership.md` |
| Callers | [`/sai-build`](../commands/sai-build.md#2-questions-before-the-first-worker), [`/sai-deep-review`](../commands/sai-deep-review.md#2-start-round) |
| Harness notes | Native `AskUserQuestion` on Claude Code; native `question` on opencode |

## Role

Resolve a verified conflict over the shared Implement session before any other
question or answer is processed. Consent applies to the inspected conflicting
run.

## Flow

**Prompts:** Always loaded: 1.1k; with every on-demand file: 1.1k.

```mermaid
flowchart TD
    subgraph OWN["implement-ownership.md (1.1k)"]
        N{"Native question available and permitted?"}
        N -->|no| STOP["Print reciprocal refusal and stop"]
        N -->|yes| Q(["Discard and start / Stop"])
        Q -->|"stop or cancelled"| STOP
        Q -.->|discard| SAFE[["🔗 safe-operations skill"]]
        SAFE --> D>"sai-state implement-discard<br/>Restore swaps, retire inspected state, remove verified resources"]
        D -->|failure| ERR["Print the detail and stop"]
        D -->|success| NEW["Use fresh inspection verdict;<br/>report preserved unsquashed commits"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class SAFE lazy
```

> **Links:** [safe-operations](../skills/safe-operations.md)

## Load tree

Root: `sai/policies/implement-ownership.md`, installed as `sai/policies/implement-ownership.md`. Always loaded: 1.1k; with every on-demand file: 1.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 1 nodes, 1 conditional, 1 skills, 0 unresolved, 1.1k chars
sai/policies/implement-ownership.md  (1.1k)
  ? [skill] safe-operations
```

```mermaid
flowchart LR
    N0["policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
    subgraph ONDEMAND["On demand (Fetch?)"]
        N1["🔗 safe-operations skill"]
    end
    N0 -.->|"on demand"| N1
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N1 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md)

## Links

| Reference | Page |
|---|---|
| Build | [Build's questions](../commands/sai-build.md#2-questions-before-the-first-worker) |
| Deep Review | [Deep Review's Start round](../commands/sai-deep-review.md#2-start-round) |
| Retirement gate | [safe-operations](../skills/safe-operations.md) |

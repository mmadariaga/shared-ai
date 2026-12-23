# Review segment coordinator

| | |
|---|---|
| Kind | Coordinator card (segment), followed in the main session of `/sai-deep-review` |
| Size | Always loaded: 25.1k; with every on-demand file: 39.7k. |
| Card | `sai/commands/review/coordinator.md` |
| Invoked by | [`/sai-deep-review` coordinator](sai-deep-review.md) § Segments 1 (Start step 5). `/sai-build` does not run it: its review stage dispatches the worker directly in patch mode |
| Worker | [`sai-4-review-worker`](../workers/sai-4-review-worker.md), review mode |
| State machine | `review-steps@1` (session key `review-{name}`) |
| Step files | `review/steps/establish-diff-scope.md`, `resolve-review-analysis.md`, `close-review-outcome.md` (pointers from `review-steps@1`) |

## Role

The first segment of `/sai-deep-review`, its only caller: it receives the
resolved change and the review's options (the parent branch already resolved for
a diff scope), reviews that scope in a fresh worker, and leaves `review.md`. It
fixes nothing and prints no report of its own: the deep-review Close carries its
counts. Its § Obstacles also serve the audit segment.

## 1. Step machine and dispatch

**Prompts:** Always loaded: 7.7k; with every on-demand file: 7.7k.

```mermaid
flowchart TD
    subgraph SM["coordinator.md (4.1k) › § Step machine"]
        S5[("review-{name} · review-steps@1<br/>per stage-machine-steps.md (3.6k)")]
    end
    S5 --> W1
    subgraph WK["coordinator.md (4.1k) › § The worker"]
        W1["🔗 Create sai-4-review-worker (review-worker binding), role review<br/>creation message: Active step: establish-diff-scope ·<br/>change, scope options, review.md path"]
        W1 --> W3>"receive --command review → progress emit → next pointer"]
        W3 -->|"next.follow"| W2["Continue: Active step: next pointer"]
        W2 --> W3
        W3 --> W4["Terminal report"]
    end
    W4 --> CL[["🔗 § Close (section 2)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class W1,W2 subagent
```

The worker's three steps (`establish-diff-scope` → `resolve-review-analysis` →
`close-review-outcome`) are drawn on its [page](../workers/sai-4-review-worker.md).

> **Links:** [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [section 2](#2-close-and-obstacles)

## 2. Close and obstacles

**Prompts:** Always loaded: 10.5k; with every on-demand file: 10.5k.

```mermaid
flowchart TD
    subgraph CL["coordinator.md (4.1k) › § Close"]
        R{"Report"}
        R -->|"completed, outcome: no-changes"| NC["no review.md, nothing committed<br/>(deep-review Close reads the field)"]
        R -->|failed| FL["Print summary, no closing line, nothing committed"]
        R -->|completed| V>"¶ Verify<br/>lint.js review-report --json exits 0 ·<br/>worker counts = tool counts"]
        V --> CM>"¶ Commit<br/>plan-git.js checkpoint: temporary commit of review"]
    end
    V -->|fails| OB
    subgraph OBS["coordinator.md (4.1k) › § Obstacles"]
        OB["review-report (and audit-report for the audit segment):<br/>corrected instruction · new worker · mechanical tally repair (never a finding)"]
        OB --> ESC(["escalate per obstacle-escalation.md (6.4k): nothing is committed"])
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class OB subagent
```

> **Links:** [`/sai-deep-review` coordinator](sai-deep-review.md)

## Load tree

Root: `sai/commands/review/coordinator.md`, installed as `sai/commands/review/coordinator.md`. Always loaded: 25.1k; with every on-demand file: 39.7k.

Raw `fetch.js` output:

```text
graph: 1 entries, 8 nodes, 3 conditional, 0 skills, 0 unresolved, 39.6k chars
sai/commands/review/coordinator.md  (4.1k)
  sai/policies/obstacle-escalation.md  (6.4k)
  sai/orchestration/workers/bindings/review-worker.md  (1.8k)
    sai/policies/subagent-coordinator.md  (10.1k)
      sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/opencode-dispatch.md  (5.1k)
```

```mermaid
flowchart LR
    N0["commands/review/coordinator.md (4.1k)<br/>review segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N2["🔗 orchestration/workers/bindings/review-worker.md (1.8k)<br/>binding: creates sai-4-review-worker"]
        N3["policies/subagent-coordinator.md (10.1k)<br/>run, receive, and dispose workers"]
        N4["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N5["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N6["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N7["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N3 --> N4
    N3 -.->|"progress report to a step machine"| N5
    N5 --> N6
    N2 -.->|"route query answers opencode"| N7
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N5,N6,N7 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [sai-4-review-worker](../workers/sai-4-review-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` coordinator (caller) | [coordinators/sai-deep-review.md](sai-deep-review.md) |
| `sai-4-review-worker` | [workers/sai-4-review-worker.md](../workers/sai-4-review-worker.md) |

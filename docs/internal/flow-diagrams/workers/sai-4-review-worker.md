# `sai-4-review-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 25.9k; with every on-demand file: 70.8k. |
| Card | `sai/commands/review/worker.md` → `sai/commands/review/steps/common.md` |
| Step files | `review/steps/establish-diff-scope.md`, `resolve-review-analysis.md`, `close-review-outcome.md` (pointers from the review step machine; review mode only) |
| Binding | `sai/orchestration/workers/bindings/review-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [`/sai-build` coordinator](../coordinators/sai-build.md) § Review stage (patch mode); the [review segment](../coordinators/review-segment.md) of [`/sai-deep-review`](../commands/sai-deep-review.md) (review mode) |

## Role

Reviews a change in a fresh worker. It has two modes. **Review mode** writes
`review.md` and fixes nothing. **Build patch mode** (`/sai-build` review stage)
patches defects in the expert's diff and writes no `review.md`. It may dispatch
`budget-explorer` only, within a shared cap of eight dispatches.

## Flow

**Prompts:** Always loaded: 25.9k; with every on-demand file: 70.8k.

```mermaid
flowchart TD
    C["Creation: ready prompt only"] --> R["event: ready"]
    R --> M["Task message<br/>--report-dir · brief"]
    M --> MODE{"brief says mode: patch?"}
    MODE -->|yes| P1
    subgraph PM["review/worker.md (5.9k) › § Build patch mode"]
        P1["1. Read git diff &lt;build_head&gt; -- &lt;paths&gt; + untracked"]
        P1 --> P2["2. Patch defects the diff introduces<br/>smallest change, inside the brief's paths"]
        P2 --> P3["3. Commit nothing"]
        P3 --> P4["4. completed report with patches<br/>(identifier, paths, justification)"]
        P4 -.->|"counters continuation, ≤ 3 rounds"| CN["counters: one argument per retirement<br/>no file changed"]
    end
    MODE -->|no| S0
    subgraph RV["review/worker.md (5.9k) › § Step message"]
        S0["1. review-intake (steps/common.md (2.4k))"] --> S1["Active step: establish-diff-scope"]
        S1 -->|"empty diff"| NC["completed, outcome: no-changes"]
        S1 --> PR1["progress report"]
        PR1 --> S2["Active step: resolve-review-analysis"]
        S2 --> PR2["progress report"]
        PR2 --> S3["Active step: close-review-outcome<br/>review.md written and verified"]
        S3 --> FIN["completed: review_path, counts, recommended_audits"]
    end
    S2 -.->|"lookups, adversary challenge"| BE["🔗 budget-explorer (≤ 8 dispatches)"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class BE subagent
```

The review-mode steps are reached through `next.follow` pointers from
`review-steps@1`, so they are not marked on demand. Only the review segment of
`/sai-deep-review` runs review mode.

> **Links:** [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [review segment](../coordinators/review-segment.md) ·
> [budget-explorer](budget-explorer.md)

## Report

```yaml
# patch mode
status: completed
summary: string
changed_files: string[]
patches: [{identifier, paths, justification}]   # counters: [{identifier, argument}] on a continuation

# review mode (last step)
status: completed
summary: string
changed_files: [openspec/changes/{name}/review.md]
review_path: string
counts: {critical, high, medium, low, questions}
recommended_audits: string
```

## Load tree

Root: `sai/commands/review/worker.md`, installed as `sai/commands/review/worker.md`. Always loaded: 25.9k; with every on-demand file: 70.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 10 nodes, 5 conditional, 2 skills, 0 unresolved, 70.8k chars
sai/commands/review/worker.md  (5.9k)
  sai/commands/review/steps/common.md  (2.4k)
    [skill] budget-ro
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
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
    N0["commands/review/worker.md (5.9k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/review/steps/common.md (2.4k)<br/>review rules"]
        N2["🔗 budget-ro skill"]
        N3["policies/remember.md (2.8k)<br/>standing session rules"]
        N4["🔗 token-efficient-languages skill"]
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
    N1 --> N2
    N1 --> N3
    N3 --> N4
    N0 --> N5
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

> **Links:** [budget](../skills/budget.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| `/sai-build` coordinator (patch mode) | [coordinators/sai-build.md](../coordinators/sai-build.md) |
| `budget-explorer` | [workers/budget-explorer.md](budget-explorer.md) |
| Review segment (review mode) | [coordinators/review-segment.md](../coordinators/review-segment.md) |
| `/sai-deep-review` | [commands/sai-deep-review.md](../commands/sai-deep-review.md) |

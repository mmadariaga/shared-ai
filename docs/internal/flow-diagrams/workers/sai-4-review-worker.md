# `sai-4-review-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 7.3k; with every on-demand file: 7.3k. |
| Card | `sai/commands/review/worker.md` → `sai/commands/review/steps/common.md` |
| Step files | `review/steps/establish-diff-scope.md`, `resolve-review-analysis.md`, `close-review-outcome.md` (pointers from the review step machine; review mode only) |
| Binding | `sai/orchestration/workers/bindings/review-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [`/sai-build` coordinator](../coordinators/sai-build.md) § Review stage (patch mode); the [review segment](../coordinators/review-segment.md) of [`/sai-deep-review`](../commands/sai-deep-review.md) (review mode) |

## Role

Reviews a change in a fresh worker. It has two modes. **Review mode** writes
`review.md` and fixes nothing. **Build patch mode** (`/sai-build` review stage)
reads the whole build from its run base, patches the defects it finds, reports
those that need a test change, and writes no `review.md`. It may dispatch
`budget-explorer` only, within a shared cap of eight dispatches.

## Flow

**Prompts:** Always loaded: 7.3k; with every on-demand file: 7.3k.

```mermaid
flowchart TD
    M["Creation message<br/>envelope (protocol lines + Chat language lines, stripped) · brief"]
    M --> MODE{"brief says mode: patch?"}
    MODE -->|yes| P1
    subgraph PM["review/worker.md (4.9k) › § Build patch mode"]
        P1["1. Read git diff &lt;run base&gt; -- &lt;paths&gt; + untracked (whole build)"]
        P1 --> P2["2. Patch defects the diff introduces<br/>smallest change, inside the brief's paths;<br/>a fix that needs a test → findings entry, no patch"]
        P2 --> P3["3. Commit nothing"]
        P3 --> P4["4. completed report with patches<br/>(identifier, paths, justification) and findings"]
        P4 -.->|"counters continuation, ≤ 3 rounds"| CN["counters: one argument per retirement<br/>no file changed"]
    end
    MODE -->|no| S0
    subgraph RV["review/worker.md (4.9k) › § Step message"]
        S0["1. review-intake (steps/common.md (2.4k))"] --> S1["Active step: establish-diff-scope"]
        S1 -->|"empty diff against the brief's --parent-branch"| NC["completed, outcome: no-changes"]
        S1 --> PR1["progress report"]
        PR1 --> S2["Active step: resolve-review-analysis"]
        S2 --> PR2["progress report"]
        PR2 --> S3["Active step: close-review-outcome<br/>review.md written · lint.js review-report exits 0"]
        S3 --> FIN["completed: review_path, counts (the tool's)"]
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
patches: [{identifier, paths, justification}]
findings: [{identifier, location, issue}]   # defects that need a test change; counters: [{identifier, argument}] on a continuation

# review mode (last step)
status: completed
summary: string
changed_files: [openspec/changes/{name}/review.md]
review_path: string
counts: {critical, high, medium, low, questions}   # shapes: worker-report-validator.js validate --help --command review
```

## Load tree

Root: `sai/commands/review/worker.md`, installed as `sai/commands/review/worker.md`. Always loaded: 7.3k; with every on-demand file: 7.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 2 nodes, 0 conditional, 1 skills, 0 unresolved, 7.3k chars
sai/commands/review/worker.md  (4.9k)
  sai/commands/review/steps/common.md  (2.4k)
    [skill] budget-ro
```

```mermaid
flowchart LR
    N0["commands/review/worker.md (4.9k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/review/steps/common.md (2.4k)<br/>review rules"]
        N2["🔗 budget-ro skill"]
    end
    N0 --> N1
    N1 --> N2
```

> **Links:** [budget](../skills/budget.md)

## Links

| Node | Page |
|---|---|
| `/sai-build` coordinator (patch mode) | [coordinators/sai-build.md](../coordinators/sai-build.md) |
| `budget-explorer` | [workers/budget-explorer.md](budget-explorer.md) |
| Review segment (review mode) | [coordinators/review-segment.md](../coordinators/review-segment.md) |
| `/sai-deep-review` | [commands/sai-deep-review.md](../commands/sai-deep-review.md) |

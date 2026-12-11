# Review segment coordinator

| | |
|---|---|
| Kind | Coordinator card (segment), followed in the main session of `/sai-deep-review` |
| Size | Always loaded: 97.1k; with every on-demand file: 130.7k. |
| Card | `sai/commands/review/coordinator.md` (+ `options.md`) |
| Invoked by | [`/sai-deep-review` coordinator](sai-deep-review.md) § Segments 1 (Start step 5). `/sai-build` does not run it: its review stage dispatches the worker directly in patch mode |
| Worker | [`sai-4-review-worker`](../workers/sai-4-review-worker.md), review mode |
| State machine | `review-steps@1` (session key `review-{name}`) |
| Step files | `review/steps/establish-diff-scope.md`, `resolve-review-analysis.md`, `close-review-outcome.md` (pointers from `review-steps@1`) |

## Role

Reviews one scope of a change in a fresh worker and leaves `review.md`: by
default the diff against the parent branch, or the whole tree (`--full`) or a
directory (`--path`). It fixes nothing. Its triage section (`Surface touched`)
decides which audits `/sai-deep-review` runs. It asks nothing unless the worker
cannot produce a valid report.

## 1. Start and dispatch

**Prompts:** Always loaded: 97.1k; with every on-demand file: 130.7k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (13.5k) › § Start"]
        S1>"1. prereqs-check.md (1.9k) · prereqs-paths.md (0.8k)"]
        S1 --> S2["2. Options: --full, --path, --parent-branch<br/>(review/options.md (0.8k))"]
        S2 --> S3["3. Resolve the change name"]
        S3 --> S4{"4. proposal.md exists?"}
        S4 -->|no| END["Cannot start … missing proposal.md (end)"]
        S4 --> S5[("5. spawn review-{name} · reset review-steps@1")]
        S5 --> S6>"6. transfer.js open: report dir + scratch folder"]
    end
    S6 --> W1
    subgraph WK["coordinator.md (13.5k) › § The worker"]
        W1["🔗 Create sai-4-review-worker (review-worker binding)<br/>ready prompt only"]
        W1 --> W2["Task: --report-dir · Active step: establish-diff-scope ·<br/>change, scope options, review.md path, scratch folder"]
        W2 --> W3>"receive: progress-… → emit --progress review-steps@1<br/>→ next pointer"]
        W3 -->|"next.follow"| W2
        W3 --> W4["Terminal report (--command review)"]
        W2 -.-> UD["¶ Undelivered reports<br/>watch: review.md + scratch folder"]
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

**Prompts:** Always loaded: 97.1k; with every on-demand file: 130.7k.

```mermaid
flowchart TD
    subgraph CL["coordinator.md (13.5k) › § Close"]
        R{"Report"}
        R -->|"completed, outcome: no-changes"| NC["No changes detected … · no review.md · Review done."]
        R -->|failed| FL["Print summary, no closing line, nothing committed"]
        R -->|completed| V>"¶ Verify<br/>finding ids match severities · 3 Surface touched lines ·<br/>Summary tally = counts"]
        V --> CM["¶ Commit<br/>git check-ignore → commit review.md alone"]
        CM --> RP["¶ Report<br/>summary + recommended_audits → Review done."]
    end
    V -->|fails| OB
    subgraph OBS["coordinator.md (13.5k) › § Obstacles"]
        OB["review-report: corrected instruction · new worker ·<br/>mechanical tally repair (never a finding)"]
        OB --> ESC(["escalate: nothing is committed"])
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class OB subagent
```

Inside `/sai-deep-review` the commit subject is `chore(deep-review): temporary
commit of review`, it emits `build_head`, and `Deep review done.` replaces
`Review done.`.

> **Links:** [`/sai-deep-review` coordinator](sai-deep-review.md)

## Load tree

Root: `sai/commands/review/coordinator.md`, installed as `sai/commands/review/coordinator.md`. Always loaded: 97.1k; with every on-demand file: 130.7k.

Raw `fetch.js` output:

```text
graph: 1 entries, 19 nodes, 4 conditional, 2 skills, 0 unresolved, 130.6k chars
sai/commands/review/coordinator.md  (13.5k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/obstacle-escalation.md  (6.4k)
  sai/policies/finding-state.md  (3.5k)
  sai/policies/stage-machine-steps.md  (5.6k)
    sai/policies/stage-machine.md  (12.5k)
  sai/policies/worker-report-transport.md  (12.1k)
    ? sai/policies/worker-report-author.md  (2.6k)
    ? sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/policies/worker-report-budget.md  (5.3k)
  sai/commands/review/options.md  (0.8k)
  sai/policies/prereqs-check.md  (1.9k)
  sai/policies/prereqs-paths.md  (0.8k)
  sai/orchestration/workers/bindings/review-worker.md  (2.6k)
    sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/policies/opencode-dispatch.md  (6.8k)
```

```mermaid
flowchart LR
    N0["commands/review/coordinator.md (13.5k)<br/>review segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N6["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N7["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N8["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N9["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N10["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N11["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N15["commands/review/options.md (0.8k)<br/>review scope options"]
        N16["policies/prereqs-check.md (1.9k)<br/>prereqs.js verdict literals"]
        N17["policies/prereqs-paths.md (0.8k)<br/>OpenSpec path table"]
        N18["🔗 orchestration/workers/bindings/review-worker.md (2.6k)<br/>binding: creates sai-4-review-worker"]
        N19["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N12["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N13["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N14["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N20["policies/opencode-dispatch.md (6.8k)<br/>opencode-routed agents"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N0 --> N7
    N0 --> N8
    N0 --> N9
    N9 --> N10
    N0 --> N11
    N11 -.->|"saving a report as a routed worker"| N12
    N11 -.->|"subagent operation or report receipt"| N13
    N11 -.->|"dispatching a budget agent"| N14
    N0 --> N15
    N0 --> N16
    N0 --> N17
    N0 --> N18
    N18 --> N19
    N18 -.->|"route query answers opencode"| N20
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N12,N13,N14,N20 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` coordinator (caller) | [coordinators/sai-deep-review.md](sai-deep-review.md) |
| `sai-4-review-worker` | [workers/sai-4-review-worker.md](../workers/sai-4-review-worker.md) |

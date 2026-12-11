# Design segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Size | Always loaded: 148.4k; with every on-demand file: 158.2k. |
| Card | `sai/commands/design/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 2 |
| Workers | [`sai-2-design-worker`](../workers/sai-2-design-worker.md) (phase 1), [`sai-2-red-worker`](../workers/sai-2-red-worker.md) (phase 2) |
| Step machines | `design-steps@1`: `design-intake` (inline) → `research` → `design` → `tasks`; `red-steps@1` |

## Role

Designs the approved change into `design.md` and `tasks.md`, then has the plan
RED write the interface stubs and the failing tests of the whole change.
Invoking the segment approves the specs. No review round and no commit.

## Flow

**Prompts:** Always loaded: 20.7k; with every on-demand file: 20.7k.

```mermaid
flowchart TD
    subgraph ST["design/coordinator.md (15.6k) › § Start"]
        S1["1. Drop --fast-track / --supervised / --expert-review"] --> S2["2. Change name + feedback<br/>(empty: the only change with proposal.md)"]
        S2 -->|"none or several"| STOP2["🔗 Cannot start /sai-plan: … (end, nothing written)"]
        S2 --> S3{"3. proposal.md + specs/<br/>(or skip_specs)?"}
        S3 -->|no| STOP["Cannot start … (end)"]
        S3 -->|yes| S4[("4. segment-start design<br/>reset design-steps@1")]
        S4 --> S5["5. Record the dirty baseline"]
    end
    S5 --> P1
    subgraph PH1["§ The segment › § Phase 1: the design"]
        P1["🔗 Binding design-worker.md (2.6k)<br/>sai-2-design-worker (brief: research pointers)"]
        P1 --> CYC[["🔗 plan segment cycle"]]
        CYC --> SD{"¶ Spec defects<br/>amend proposal/specs in place?"}
        SD --> DONE1["design.md + tasks.md"]
    end
    DONE1 --> MC1>"¶ Mechanical checks on the last step of phase 1"]
    MC1 --> SC{"Any tasks.md step lists<br/>**Scenarios**?"}
    SC -->|no| MC
    SC -->|yes| P2
    subgraph PH2["§ Phase 2: the plan tests"]
        P2["🔗 Binding design-red-worker.md (2.6k)<br/>sai-2-red-worker · reset red-steps@1"]
        P2 --> ACC>"¶ Acceptance (E3)<br/>run each step's tests: red by assertion?"]
        ACC --> MOD{"¶ Modified tests (E5)<br/>reason names a changed signature<br/>or MODIFIED/REMOVED scenario?"}
        MOD --> COV>"¶ Scenario coverage (E6)<br/>scenario-coverage.js change"]
        COV --> WB>"¶ Write-back<br/>file-manifest.js writeback"]
        P2 -.->|needs_input| UNW["¶ Unwritable tests (E13)<br/>→ closure criterion via the design worker"]
    end
    WB --> MC
    subgraph CK["§ Mechanical checks and review criteria"]
        MC>"¶ Mechanical checks<br/>openspec validate · check-delta-headers ·<br/>check-cited-paths sai-2 · …"]
    end
    MC --> CL["§ Close<br/>design summary, plan tests per step,<br/>modified tests, closure-criterion steps"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class P1,P2,ACC,COV,MC,MC1 subagent
```

Both workers stay alive until the plan stage of the coordinator closes: the
expert's feedback goes to the design worker.

> **Links:** [plan segment cycle](plan-cycle.md) · [`/sai-plan`](../commands/sai-plan.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [budget-executor](../workers/budget-executor.md) (acceptance runs, checks)

## Load tree

Root: `sai/commands/design/coordinator.md`, installed as `sai/commands/design/coordinator.md`. Always loaded: 148.4k; with every on-demand file: 158.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 16 nodes, 2 conditional, 3 skills, 0 unresolved, 158.2k chars
sai/commands/design/coordinator.md  (15.6k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (27.3k)
  sai/policies/stage-machine-steps.md  (5.6k)
    sai/policies/stage-machine.md  (12.5k)
  sai/commands/plan/cycle.md  (19.5k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
  sai/orchestration/workers/bindings/design-worker.md  (2.6k)
    sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/policies/opencode-dispatch.md  (6.8k)
  sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
  ? sai/policies/tool-results.md  (3.0k)
```

```mermaid
flowchart LR
    N0["commands/design/coordinator.md (15.6k)<br/>design segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["🔗 budget skill"]
        N6["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/cache-warming.md (27.3k)<br/>prompt-cache warming"]
        N9["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N10["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N11["🔗 commands/plan/cycle.md (19.5k)<br/>segment cycle"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N13["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N14["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N15["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N17["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N16["policies/opencode-dispatch.md (6.8k)<br/>opencode-routed agents"]
        N18["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N0 --> N6
    N6 --> N7
    N0 --> N8
    N0 --> N9
    N9 --> N10
    N0 --> N11
    N11 --> N12
    N11 --> N13
    N0 --> N14
    N14 --> N15
    N14 -.->|"route query answers opencode"| N16
    N0 --> N17
    N0 -.->|"before reading a tool result"| N18
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N16,N18 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](plan-cycle.md) ·
> [budget](../skills/budget.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](plan-cycle.md) |
| `sai-2-design-worker`, `sai-2-red-worker` | [sai-2-design-worker](../workers/sai-2-design-worker.md) · [sai-2-red-worker](../workers/sai-2-red-worker.md) |
| `safe-operations`, `budget`, `token-efficient-languages` | [safe-operations](../skills/safe-operations.md) · [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |

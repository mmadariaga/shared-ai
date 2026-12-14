# Design segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Size | Always loaded: 124.1k; with every on-demand file: 138.2k. |
| Card | `sai/commands/design/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 2 |
| Workers | [`sai-2-design-worker`](../workers/sai-2-design-worker.md) (phase 1), [`sai-2-red-worker`](../workers/sai-2-red-worker.md) (phase 2) |
| Step machines | `design-steps@1`: `design-intake` (inline) → `research` → `design` → `tasks`; `red-steps@1` |

## Role

Designs the approved change into `design.md` and `tasks.md`, then has the plan
RED write the interface stubs and the failing tests of the whole change.
Invoking `/sai-plan` approves the specs. The segment shares Plan's open session
and makes no commit or review round of its own.

## Flow

**Prompts:** Always loaded: 15.4k; with every on-demand file: 15.4k.

```mermaid
flowchart TD
    subgraph ST["design/coordinator.md (10.3k) › § Start"]
        S3{"1. proposal.md + specs/<br/>(or skip_specs)?"}
        S3 -->|no| STOP["Cannot start … (end)"]
        S3 -->|yes| S4[("2. In Plan's open session: segment-start design<br/>reset design-steps@1<br/>first draft or rerun, feedback.md when given")]
    end
    S4 --> P1
    subgraph PH1["§ The segment › § Phase 1: the design"]
        P1["🔗 Binding design-worker.md (2.6k)<br/>sai-2-design-worker (brief: research pointers)"]
        P1 --> CYC[["🔗 plan segment cycle"]]
        CYC --> SD{"¶ Spec defects<br/>amend proposal/specs in place?"}
        SD --> DONE1["design.md + tasks.md"]
    end
    DONE1 --> MC1>"Verify Design proof on the last step of phase 1"]
    MC1 --> SC{"Any tasks.md step lists<br/>**Scenarios**?"}
    SC -->|no| MC
    SC -->|yes| P2
    subgraph PH2["§ Phase 2: the plan tests"]
        P2["🔗 Binding design-red-worker.md (2.6k)<br/>sai-2-red-worker · reset red-steps@1"]
        P2 --> ACC>"¶ Acceptance (E3)<br/>verify RED evidence: assertion or guard?"]
        ACC --> MOD{"¶ Modified tests (E5)<br/>reason names a changed signature<br/>or MODIFIED/REMOVED scenario?"}
        MOD --> COV>"¶ Scenario coverage (E6)<br/>scenario-coverage.js change"]
        COV --> WB>"¶ Write-back<br/>file-manifest.js writeback"]
        P2 -.->|needs_input| UNW["¶ Unwritable tests (E13)<br/>→ closure criterion via the design worker"]
    end
    WB --> MC
    subgraph CK["§ Mechanical checks and review criteria"]
        MC{"¶ Integrated validation<br/>expert=no?"}
        MC -->|yes| FV["🔗 sai-2-design-worker<br/>final proof on integrated tree"]
        FV -->|failure| STOP
    end
    MC -->|no| CL["§ Close<br/>return evidence and notices to Plan"]
    FV -->|verified| CL
    CL --> DONE[("segment-done design<br/>Plan keeps the session open")]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class P1,P2,FV subagent
```

Plan RED is disposed on successful Design close. With `no`, Design is also
disposed after final proof; otherwise it stays for expert feedback and
verification-related questions.

> **Links:** [plan segment cycle](plan-cycle.md) · [`/sai-plan`](../commands/sai-plan.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [budget-executor](../workers/budget-executor.md)

## Load tree

Root: `sai/commands/design/coordinator.md`, installed as `sai/commands/design/coordinator.md`. Always loaded: 124.1k; with every on-demand file: 138.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 17 nodes, 3 conditional, 3 skills, 0 unresolved, 138.2k chars
sai/commands/design/coordinator.md  (10.3k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (25.1k)
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
  sai/commands/plan/cycle.md  (14.1k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/commands/plan/validation.md  (4.4k)
  sai/orchestration/workers/bindings/design-worker.md  (2.6k)
    sai/policies/worker-lifecycle.md  (17.0k)
    ? sai/policies/opencode-dispatch.md  (6.7k)
  sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
  ? sai/policies/tool-results.md  (3.0k)
```

```mermaid
flowchart LR
    N0["commands/design/coordinator.md (10.3k)<br/>design segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["🔗 budget skill"]
        N6["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/cache-warming.md (25.1k)<br/>prompt-cache warming"]
        N9["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N10["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N11["🔗 commands/plan/cycle.md (14.1k)<br/>segment cycle"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N13["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N15["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N16["policies/worker-lifecycle.md (17.0k)<br/>dispose workers and helpers"]
        N18["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N14["commands/plan/validation.md (4.4k)<br/>validation ownership and proof"]
        N17["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N19["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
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
    N11 -.->|"prepare or accept Plan proof"| N14
    N0 --> N15
    N15 --> N16
    N15 -.->|"route query answers opencode"| N17
    N0 --> N18
    N0 -.->|"before reading a tool result"| N19
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N14,N17,N19 lazy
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

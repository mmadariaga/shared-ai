# Design segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Size | Always loaded: 48.7k; with every on-demand file: 57.0k. |
| Card | `sai/commands/design/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 2 |
| Workers | [`sai-2-design-worker`](../workers/sai-2-design-worker.md) (phase 1), [`sai-2-red-worker`](../workers/sai-2-red-worker.md) (phase 2) |
| Step machines | `design-steps@1`: `design-intake` (inline) → `research` → `design`; `red-steps@1` |

## Role

Designs the approved change into a decisions-only `design.md` with a verified
Test Command (design-lite, disposed on delivery), then has the plan RED decide
the interfaces, write stubs and tests one step at a time, and
complete the provisional `tasks.md`.
It runs only after the spec segment completed, which leaves `proposal.md` and
`specs/` (or `skip_specs: true`). Invoking `/sai-plan` approves the specs. The
segment shares Plan's open session and makes no commit or review round of its own.

## Flow

**Prompts:** Always loaded: 19.7k; with every on-demand file: 19.7k.

```mermaid
flowchart TD
    subgraph ST["design/coordinator.md (16.0k) › § Start"]
        S4[("1. In Plan's open session: segment-start design<br/>reset design-steps@1<br/>first draft or rerun, feedback.md when given")]
    end
    S4 --> OF["2. Out-of-scope fixes<br/>append each declared fix to declared-fixes.md"]
    OF --> P1
    subgraph PH1["§ The segment › § Phase 1: the design"]
        P1["🔗 Binding design-worker.md (1.8k)<br/>sai-2-design-worker (brief: goal, research pointers)"]
        P1 --> CYC[["🔗 plan segment cycle"]]
        CYC --> SD{"¶ Spec defects<br/>amend proposal/specs in place?"}
        SD --> DONE1["design.md + verified Test Command + provisional tasks.md<br/>preserve assignments on resume"]
    end
    DONE1 --> MC1>"Verify Design proof on the last step of phase 1"]
    MC1 -->|dispose design-lite| P2
    subgraph PH2["§ Phase 2: the plan tests and `tasks.md`"]
        P2["🔗 Binding design-red-worker.md (1.8k)<br/>sai-2-red-worker · reset red-steps@1"]
        P2 --> BP["First pending step → Plan RED brief → report"]
        BP --> ACC>"¶ Acceptance (E3)<br/>verify RED evidence: assertion or guard?"]
        ACC --> MOD{"¶ Modified tests (E5)<br/>plan-git.js snapshot → scope<br/>reason names a changed signature<br/>or MODIFIED/REMOVED scenario?"}
        MOD --> COV>"¶ Scenario coverage (E6)<br/>step, then change at closure"]
        COV --> WB>"¶ Write-back<br/>file-manifest.js writeback"]
        P2 -.->|needs_input| UNW["¶ Unwritable tests (E5)<br/>amend and revalidate or route"]
        WB -->|incomplete| ROT{"Context above threshold?"}
        ROT -->|yes| HO["Hand-off → dispose → successor"] --> BP
        ROT -->|no or measurement failed| BP
        WB --> GF["¶ Gate failures (E8)<br/>back to latest plan RED"]
    end
    WB -->|complete| MC
    P2 --> NT>"No pending step: closure once, no rotation"] --> WB
    subgraph CK["§ Mechanical checks and review criteria"]
        MC{"¶ Integrated validation<br/>expert=no?"}
        MC -->|yes| FV["🔗 sai-2-red-worker<br/>final proof on integrated tree"]
        FV -->|failure| STOP["Stop: no commit or publication"]
    end
    MC -->|no| CL["§ Close<br/>return evidence and notices to Plan"]
    FV -->|verified| CL
    CL --> DONE[("segment-done design<br/>Plan keeps the session open")]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class P1,P2,FV subagent
```

Design-lite is disposed on delivery. Plan RED is disposed on successful Design
close, after final proof; the expert contrast uses a fresh design worker.

> **Links:** [plan segment cycle](plan-cycle.md) · [`/sai-plan`](../commands/sai-plan.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [budget-executor](../workers/budget-executor.md)

## Load tree

Root: `sai/commands/design/coordinator.md`, installed as `sai/commands/design/coordinator.md`. Always loaded: 48.7k; with every on-demand file: 57.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 11 nodes, 2 conditional, 3 skills, 0 unresolved, 56.9k chars
sai/commands/design/coordinator.md  (16.0k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
      sai/policies/tool-call-notes.md  (2.7k)
  sai/orchestration/workers/bindings/design-worker.md  (1.8k)
    sai/policies/subagent-coordinator.md  (10.2k)
    ? sai/policies/opencode-dispatch.md  (5.1k)
  sai/orchestration/workers/bindings/design-red-worker.md  (1.8k)
  sai/policies/context-rotation.md  (3.9k)
  ? sai/policies/tool-results.md  (3.2k)
```

```mermaid
flowchart LR
    N0["commands/design/coordinator.md (16.0k)<br/>design segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/remember.md (2.8k)<br/>standing session rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["🔗 safe-operations skill"]
        N4["🔗 budget skill"]
        N5["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N6["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["🔗 orchestration/workers/bindings/design-worker.md (1.8k)<br/>binding: creates sai-2-design-worker"]
        N9["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N11["🔗 orchestration/workers/bindings/design-red-worker.md (1.8k)<br/>binding: creates sai-2-red-worker"]
        N12["policies/context-rotation.md (3.9k)"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N13["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N1 --> N2
    N0 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N6 --> N7
    N0 --> N8
    N8 --> N9
    N8 -.->|"route query answers opencode"| N10
    N0 --> N11
    N0 --> N12
    N0 -.->|"before reading a tool result"| N13
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N13 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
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

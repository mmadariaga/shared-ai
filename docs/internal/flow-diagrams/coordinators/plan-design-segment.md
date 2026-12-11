# Design segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Card | `sai/commands/design/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 2 |
| Workers | [`sai-2-design-worker`](../workers/sai-2-design-worker.md) (phase 1), [`sai-2-red-worker`](../workers/sai-2-red-worker.md) (phase 2) |
| Step machines | `design-steps@1`: `design-intake` (inline) → `research` → `design` → `tasks`; `red-steps@1` |

## Role

Designs the approved change into `design.md` and `tasks.md`, then has the plan
RED write the interface stubs and the failing tests of the whole change.
Invoking the segment approves the specs. No review round and no commit.

## Flow

```mermaid
flowchart TD
    subgraph ST["design/coordinator.md › § Start"]
        S1["1. Drop --fast-track / --supervised / --expert-review"] --> S2["2. Change name + feedback"]
        S2 --> S3{"3. proposal.md + specs/<br/>(or skip_specs)?"}
        S3 -->|no| STOP["Cannot start … (end)"]
        S3 -->|yes| S4[("4. segment-start design<br/>reset design-steps@1")]
        S4 --> S5["5. Record the dirty baseline"]
    end
    S5 --> P1
    subgraph PH1["§ The segment › § Phase 1: the design"]
        P1["🔗 Binding design-worker.md<br/>sai-2-design-worker (brief: research pointers)"]
        P1 --> CYC[["🔗 plan segment cycle"]]
        CYC --> SD{"¶ Spec defects<br/>amend proposal/specs in place?"}
        SD --> DONE1["design.md + tasks.md"]
    end
    DONE1 --> SC{"Any tasks.md step lists<br/>**Scenarios**?"}
    SC -->|no| MC
    SC -->|yes| P2
    subgraph PH2["§ Phase 2: the plan tests"]
        P2["🔗 Binding design-red-worker.md<br/>sai-2-red-worker · reset red-steps@1"]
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
```

Both workers stay alive until the plan stage of the coordinator closes: the
expert's feedback goes to the design worker.

> **Links:** [plan segment cycle](plan-cycle.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [budget-executor](../workers/budget-executor.md) (acceptance runs, checks)

## Load tree

```text
sai/commands/design/coordinator.md  (15.6k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget
  sai/policies/tool-resolution.md  (7.7k)
  sai/policies/cache-warming.md  (27.3k)
  sai/policies/stage-machine-steps.md  (5.6k)
    sai/policies/stage-machine.md  (12.5k)
  sai/commands/plan/cycle.md  (19.5k)
  sai/orchestration/workers/bindings/design-worker.md  (2.8k)
    sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/policies/opencode-dispatch.md  (6.8k)
  sai/orchestration/workers/bindings/design-red-worker.md  (2.8k)
  ? sai/policies/tool-results.md  (3.0k)
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](plan-cycle.md) |
| `sai-2-design-worker`, `sai-2-red-worker` | [sai-2-design-worker](../workers/sai-2-design-worker.md) · [sai-2-red-worker](../workers/sai-2-red-worker.md) |
| `safe-operations`, `budget`, `token-efficient-languages` | [safe-operations](../skills/safe-operations.md) · [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |

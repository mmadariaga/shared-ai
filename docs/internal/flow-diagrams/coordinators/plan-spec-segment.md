# Spec segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Card | `sai/commands/spec/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 1 |
| Worker | [`sai-1-spec-proposal-worker`](../workers/sai-1-spec-proposal-worker.md) |
| Step machine | `spec-steps@1`: `spec-intake` (inline) → `research` → `proposal` → `specs` → `validation` |

## Role

Writes or refines the change's `proposal.md` and `specs/` with no human in the
loop. No review round and no commit: the plan stage does both.

## Flow

```mermaid
flowchart TD
    subgraph ST["spec/coordinator.md › § Start"]
        S1["1. Drop --fast-track / --supervised"] --> S2["2. Find the input<br/>--document-file/--document-hash, pasted document,<br/>or change name + feedback"]
        S2 --> S3{"3. Change already has<br/>proposal.md or specs/?"}
        S3 -->|"yes, with a document"| STOP["Cannot start … (end)"]
        S3 -->|no| S4[("4. segment-start spec<br/>reset spec-steps@1")]
        S4 --> S5>"5. Validate the document<br/>change-document.js (Dispatchable contract)"]
        S5 -->|flagged lines| HJ["block-hygiene-judgment"]
        S5 --> S6["6. Record the dirty baseline"]
        HJ --> S6
    end
    S6 --> SEG
    subgraph SG["spec/coordinator.md › § The segment"]
        SEG["🔗 Binding spec-worker.md<br/>sai-1-spec-proposal-worker"] --> CYC[["🔗 plan segment cycle:<br/>pointers, reports, questions"]]
        CYC --> MC>"¶ Mechanical checks<br/>openspec validate · check-delta-headers.js ·<br/>check-cited-paths.js sai-1"]
        MC --> DSA["¶ Decision-summary assumptions → assumptions.md"]
    end
    DSA --> CL
    subgraph C["spec/coordinator.md › § Close"]
        CL["Decision summary · consistency warnings ·<br/>assumptions · scope observations"]
        CL --> LINE["Standalone: Spec done in … ·<br/>inside a plan run: no closing line"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class HJ lazy
```

**¶ Plan paths:** `proposal.md`, `specs/**`, `.openspec.yaml`, and
`GLOSSARY.md` when the worker changed it. The plan stage commits them.

> **Links:** [plan segment cycle](plan-cycle.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [budget-executor](../workers/budget-executor.md) (checks)

## Load tree

```text
sai/commands/spec/coordinator.md  (9.0k)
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
  sai/policies/issue-format.md  (23.8k)
  sai/orchestration/workers/bindings/spec-worker.md  (2.8k)
    sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/policies/opencode-dispatch.md  (6.8k)
  ? sai/policies/tool-results.md  (3.0k)
  ? sai/policies/block-hygiene-judgment.md  (3.9k)
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](plan-cycle.md) |
| `sai-1-spec-proposal-worker` | [workers/sai-1-spec-proposal-worker.md](../workers/sai-1-spec-proposal-worker.md) |
| `safe-operations`, `budget`, `token-efficient-languages` | [safe-operations](../skills/safe-operations.md) · [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |

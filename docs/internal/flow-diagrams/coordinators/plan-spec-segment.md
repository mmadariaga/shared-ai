# Spec segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Size | Always loaded: 52.8k; with every on-demand file: 69.0k. |
| Card | `sai/commands/spec/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 1 |
| Worker | [`sai-1-spec-proposal-worker`](../workers/sai-1-spec-proposal-worker.md) |
| Step machine | `spec-steps@1`: `spec-intake` (inline) → `research` → `proposal` → `specs` → `validation` |

## Role

Writes or refines the change's `proposal.md` and `specs/` with no human in the
loop. No review round and no commit: the plan stage does both.

## Flow

**Prompts:** Always loaded: 15.7k; with every on-demand file: 15.7k.

```mermaid
flowchart TD
    subgraph ST["spec/coordinator.md (5.5k) › § Start"]
        S4[("1. In Plan's open session: segment-start spec<br/>reset spec-steps@1<br/>(pasted document → document.md)")]
        S4 --> S2["2. Every input starts the segment<br/>document · feedback · existing or partial artifacts · name alone"]
        S2 --> DOC{"A document came?"}
        DOC -->|no| S6
        DOC -->|yes| S5>"3. Validate the document<br/>change-document.js (Dispatchable contract)"]
        S5 -->|flagged lines| HJ["block-hygiene-judgment"]
        S5 -->|refused| STOP["Report validation failure and stop before dispatch"]
        S5 -->|"no blockers or blocker gate passed"| ROUND["Plan Start round and branch step"] --> S6["4. Record the dirty baseline (once per run, plan-git.js)"]
        HJ --> S6
    end
    S6 --> ANS[["🔗 plan/coordinator.md (8.4k) resolves Start answers<br/>before the first worker"]]
    ANS --> SEG
    subgraph SG["spec/coordinator.md (5.5k) › § The segment"]
        SEG["🔗 Binding spec-worker.md (1.8k)<br/>sai-1-spec-proposal-worker"] --> CYC[["🔗 plan segment cycle:<br/>pointers, reports, questions"]]
        CYC --> MC>"¶ Mechanical checks<br/>verify Spec proof"]
        MC --> DSA["¶ Decision-summary assumptions → assumptions.md"]
    end
    DSA --> CL
    subgraph C["spec/coordinator.md (5.5k) › § Close"]
        CL["Return evidence and notices to Plan"]
        CL --> DONE[("segment-done spec<br/>Plan keeps the session open")]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class HJ lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class SEG subagent
```

> **Links:** [plan segment cycle](plan-cycle.md) ·
> [plan coordinator](sai-plan.md#2-start-and-answers) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [budget-executor](../workers/budget-executor.md)

## Load tree

Root: `sai/commands/spec/coordinator.md`, installed as `sai/commands/spec/coordinator.md`. Always loaded: 52.8k; with every on-demand file: 69.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 13 nodes, 4 conditional, 3 skills, 0 unresolved, 69.0k chars
sai/commands/spec/coordinator.md  (5.5k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
      sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/issue-format.md  (11.7k)
  sai/policies/change-document-format.md  (8.6k)
  sai/orchestration/workers/bindings/spec-worker.md  (1.8k)
    sai/policies/subagent-coordinator.md  (10.2k)
    ? sai/policies/opencode-dispatch.md  (5.1k)
  ? sai/policies/tool-results.md  (3.2k)
  ? sai/policies/block-hygiene-judgment.md  (3.4k)
    ? sai/policies/stage-machine-documents.md  (4.5k)
```

```mermaid
flowchart LR
    N0["commands/spec/coordinator.md (5.5k)<br/>spec segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/remember.md (2.8k)<br/>standing session rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["🔗 safe-operations skill"]
        N4["🔗 budget skill"]
        N5["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N6["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/issue-format.md (11.7k)<br/>backlog issue format"]
        N9["policies/change-document-format.md (8.6k)<br/>change document format"]
        N10["🔗 orchestration/workers/bindings/spec-worker.md (1.8k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N11["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N12["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N13["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N14["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N15["policies/stage-machine-documents.md (4.5k)<br/>document emit and export"]
    end
    N0 --> N1
    N1 --> N2
    N0 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N6 --> N7
    N0 --> N8
    N0 --> N9
    N0 --> N10
    N10 --> N11
    N10 -.->|"route query answers opencode"| N12
    N0 -.->|"before reading a tool result"| N13
    N0 -.->|"check flags lines"| N14
    N14 -.->|"document registration, amendment, or export"| N15
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N12,N13,N14,N15 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](plan-cycle.md) |
| `sai-1-spec-proposal-worker` | [workers/sai-1-spec-proposal-worker.md](../workers/sai-1-spec-proposal-worker.md) |
| `safe-operations`, `budget`, `token-efficient-languages` | [safe-operations](../skills/safe-operations.md) · [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |

# Spec segment coordinator

| | |
|---|---|
| Kind | Segment card, followed by the session that drives the plan run |
| Size | Always loaded: 135.4k; with every on-demand file: 157.2k. |
| Card | `sai/commands/spec/coordinator.md` (+ [plan segment cycle](plan-cycle.md)) |
| Called by | [`/sai-plan` coordinator](sai-plan.md) § Segments › 1 |
| Worker | [`sai-1-spec-proposal-worker`](../workers/sai-1-spec-proposal-worker.md) |
| Step machine | `spec-steps@1`: `spec-intake` (inline) → `research` → `proposal` → `specs` → `validation` |

## Role

Writes or refines the change's `proposal.md` and `specs/` with no human in the
loop. No review round and no commit: the plan stage does both.

## Flow

**Prompts:** Always loaded: 16.8k; with every on-demand file: 16.8k.

```mermaid
flowchart TD
    subgraph ST["spec/coordinator.md (6.3k) › § Start"]
        S4[("1. In Plan's open session: segment-start spec<br/>reset spec-steps@1<br/>(pasted document → document.md)")]
        S4 --> S2["2. Every input starts the segment<br/>document · feedback · existing or partial artifacts · name alone"]
        S2 --> DOC{"A document came?"}
        DOC -->|no| S6
        DOC -->|yes| S5>"3. Validate the document<br/>change-document.js (Dispatchable contract)"]
        S5 -->|flagged lines| HJ["block-hygiene-judgment"]
        S5 -->|refused| STOP["Report validation failure and stop before dispatch"]
        S5 --> S6["4. Record the dirty baseline (once per run, plan-git.js)"]
        HJ --> S6
    end
    S6 --> ANS[["🔗 plan/coordinator.md (7.9k) resolves Start answers<br/>before the first worker"]]
    ANS --> SEG
    subgraph SG["spec/coordinator.md (6.3k) › § The segment"]
        SEG["🔗 Binding spec-worker.md (2.6k)<br/>sai-1-spec-proposal-worker"] --> CYC[["🔗 plan segment cycle:<br/>pointers, reports, questions"]]
        CYC --> MC>"¶ Mechanical checks<br/>verify Spec proof"]
        MC --> DSA["¶ Decision-summary assumptions → assumptions.md"]
    end
    DSA --> CL
    subgraph C["spec/coordinator.md (6.3k) › § Close"]
        CL["Return evidence and notices to Plan; dispose Spec"]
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

Root: `sai/commands/spec/coordinator.md`, installed as `sai/commands/spec/coordinator.md`. Always loaded: 135.4k; with every on-demand file: 157.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 19 nodes, 5 conditional, 3 skills, 0 unresolved, 157.3k chars
sai/commands/spec/coordinator.md  (6.3k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (24.8k)
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
  sai/commands/plan/cycle.md  (14.4k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/commands/plan/validation.md  (4.4k)
  sai/policies/issue-format.md  (17.9k)
  sai/orchestration/workers/bindings/spec-worker.md  (2.6k)
    sai/policies/worker-lifecycle.md  (17.0k)
    ? sai/policies/opencode-dispatch.md  (6.7k)
  ? sai/policies/tool-results.md  (3.0k)
  ? sai/policies/block-hygiene-judgment.md  (3.4k)
    ? sai/policies/stage-machine-documents.md  (4.3k)
```

```mermaid
flowchart LR
    N0["commands/spec/coordinator.md (6.3k)<br/>spec segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["🔗 budget skill"]
        N6["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/cache-warming.md (24.8k)<br/>prompt-cache warming"]
        N9["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N10["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N11["🔗 commands/plan/cycle.md (14.4k)<br/>segment cycle"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N13["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N15["policies/issue-format.md (17.9k)<br/>change document format"]
        N16["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N17["policies/worker-lifecycle.md (17.0k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N14["commands/plan/validation.md (4.4k)<br/>validation ownership and proof"]
        N18["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N19["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N20["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N21["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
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
    N0 --> N16
    N16 --> N17
    N16 -.->|"route query answers opencode"| N18
    N0 -.->|"before reading a tool result"| N19
    N0 -.->|"check flags lines"| N20
    N20 -.->|"document registration, amendment, or export"| N21
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N14,N18,N19,N20,N21 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](plan-cycle.md) ·
> [budget](../skills/budget.md) ·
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

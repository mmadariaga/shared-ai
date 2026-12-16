# `sai-1-spec-proposal-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 29.1k; with every on-demand file: 61.3k. |
| Card | `sai/commands/spec/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/spec/steps/{common,research,proposal,specs,validation}.md` |
| Binding | `sai/orchestration/workers/bindings/spec-worker.md` |
| Dispatched by | [spec segment](../coordinators/plan-spec-segment.md) |

## Role

Writes the normative translation of a change document: `proposal.md` and the
capability delta specs. Never design, tasks, code, or git. Lives for the whole
spec segment; each message serves one step pointer.

## Flow

**Prompts:** Always loaded: 20.5k; with every on-demand file: 20.5k.

```mermaid
flowchart TD
    subgraph WC["plan/worker-common.md (4.5k) › § Lifetime / § Messages"]
        M["Creation message: --report-dir · Active step pointer · brief<br/>later messages: continuations"]
    end
    M --> IN
    subgraph SW["spec/worker.md (7.8k)"]
        IN{"§ Intake (spec-intake)<br/>mode?"}
        IN -->|Creation| CR["document_file = only input<br/>¶ No-specs declaration → proposal only, skip_specs: true"]
        IN -->|Refinement| RF["Existing artifacts + feedback file"]
        CR & RF --> OR["issue-origin-preservation:<br/>backlog_origin, explore_origin → .openspec.yaml"]
    end
    OR --> RS
    subgraph STEPS["spec/steps/*.md (one per pointer)"]
        RS["🔗 research.md (1.7k)<br/>§ Research guide → budget-explorer"] --> PR["steps/proposal.md (1.8k)"]
        PR --> SP["specs.md (2.3k)<br/>§ Exact values in scenarios"]
        SP --> VA["validation.md (2.3k)<br/>Run Spec checks and return proof at § Completion"]
    end
    RS -.-> RH["§ Research hand-over<br/>explorer reports + annotations → research_files"]
    VA --> DN["§ Done<br/>decision summary as summary,<br/>consistency warnings as warnings"]
    M -.->|"fix round / answer<br/>(no pointer)"| FX["Correct exactly the listed findings"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class RS subagent
```

`steps/common.md` stays in force throughout: § Verification with **Rule #1 —
Proposal-to-spec self-consistency gate** and **Rule #2 — Source-grounding of
spec-pinned literals**.

**§ Write surface:** `proposal.md`, `specs/**`, `.openspec.yaml` (origins,
`skip_specs`), and `GLOSSARY.md` for resolved terms.

> **Links:** [budget-explorer](budget-explorer.md) ·
> [spec segment](../coordinators/plan-spec-segment.md)

## Report

`plan/worker-common.md` § Report: `status`, `summary`, `changed_files`,
`step_ids`, `warnings`, `notes` (+ `question`, `options` on `needs_input`),
plus `research_files` on `completed`.

## Load tree

Root: `sai/commands/spec/worker.md`, installed as `sai/commands/spec/worker.md`. Always loaded: 29.1k; with every on-demand file: 61.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 14 nodes, 7 conditional, 2 skills, 0 unresolved, 61.3k chars
sai/commands/spec/worker.md  (7.8k)
  sai/commands/plan/worker-common.md  (4.5k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    ? sai/commands/plan/validation.md  (4.2k)
  sai/policies/bounded-dispatch-retry.md  (1.8k)
  sai/commands/spec/steps/common.md  (6.1k)
    sai/policies/glossary-format.md  (2.4k)
    [skill] budget-ro
    ? sai/policies/subagent-coordinator.md  (8.5k)
      ? sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
  sai/policies/issue-origin-preservation.md  (3.7k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/stage-machine-documents.md  (4.3k)
```

```mermaid
flowchart LR
    N0["commands/spec/worker.md (7.8k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (4.5k)<br/>plan worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N5["policies/bounded-dispatch-retry.md (1.8k)<br/>subagent dispatch retries"]
        N6["commands/spec/steps/common.md (6.1k)<br/>spec step rules"]
        N7["policies/glossary-format.md (2.4k)<br/>GLOSSARY.md format"]
        N8["🔗 budget-ro skill"]
        N13["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N4["commands/plan/validation.md (4.2k)<br/>validation ownership and proof"]
        N9["policies/subagent-coordinator.md (8.5k)<br/>run, receive, and dispose workers"]
        N10["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N11["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N12["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N14["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N15["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 -.->|"prepare or accept Plan proof"| N4
    N0 --> N5
    N0 --> N6
    N6 --> N7
    N6 --> N8
    N6 -.->|"dispatching a budget agent"| N9
    N9 --> N10
    N9 -.->|"progress report to a step machine"| N11
    N11 --> N12
    N0 --> N13
    N13 -.->|"before reading a tool result"| N14
    N13 -.->|"document registration, amendment, or export"| N15
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N4,N9,N10,N11,N12,N14,N15 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Spec segment (dispatcher) | [coordinators/plan-spec-segment.md](../coordinators/plan-spec-segment.md) |
| `budget-explorer` | [workers/budget-explorer.md](budget-explorer.md) |
| `budget-ro`, `token-efficient-languages` | [skills/budget.md](../skills/budget.md) · [skills/token-efficient-languages.md](../skills/token-efficient-languages.md) |

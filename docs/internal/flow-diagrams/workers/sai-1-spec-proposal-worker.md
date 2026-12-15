# `sai-1-spec-proposal-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 36.2k; with every on-demand file: 53.6k. |
| Card | `sai/commands/spec/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/spec/steps/{common,research,proposal,specs,validation}.md` |
| Binding | `sai/orchestration/workers/bindings/spec-worker.md` |
| Dispatched by | [spec segment](../coordinators/plan-spec-segment.md) |

## Role

Writes the normative translation of a change document: `proposal.md` and the
capability delta specs. Never design, tasks, code, or git. Lives for the whole
spec segment; each message serves one step pointer.

## Flow

**Prompts:** Always loaded: 21.5k; with every on-demand file: 21.5k.

```mermaid
flowchart TD
    subgraph WC["plan/worker-common.md (5.5k) › § Lifetime / § Messages"]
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

Root: `sai/commands/spec/worker.md`, installed as `sai/commands/spec/worker.md`. Always loaded: 36.2k; with every on-demand file: 53.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 13 nodes, 4 conditional, 2 skills, 0 unresolved, 53.7k chars
sai/commands/spec/worker.md  (7.8k)
  sai/commands/plan/worker-common.md  (5.5k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/worker-report-author.md  (3.2k)
      sai/policies/tool-call-notes.md  (2.8k)
    ? sai/commands/plan/validation.md  (4.2k)
  sai/policies/bounded-dispatch-retry.md  (1.8k)
  sai/commands/spec/steps/common.md  (6.2k)
    sai/policies/glossary-format.md  (2.4k)
    [skill] budget-ro
  sai/policies/issue-origin-preservation.md  (3.7k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/stage-machine-documents.md  (4.3k)
      ? sai/policies/stage-machine.md  (5.9k)
```

```mermaid
flowchart LR
    N0["commands/spec/worker.md (7.8k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (5.5k)<br/>plan worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N5["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N7["policies/bounded-dispatch-retry.md (1.8k)<br/>subagent dispatch retries"]
        N8["commands/spec/steps/common.md (6.2k)<br/>spec step rules"]
        N9["policies/glossary-format.md (2.4k)<br/>GLOSSARY.md format"]
        N10["🔗 budget-ro skill"]
        N11["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["commands/plan/validation.md (4.2k)<br/>validation ownership and proof"]
        N12["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N13["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N14["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N4 --> N5
    N1 -.->|"prepare or accept Plan proof"| N6
    N0 --> N7
    N0 --> N8
    N8 --> N9
    N8 --> N10
    N0 --> N11
    N11 -.->|"before reading a tool result"| N12
    N11 -.->|"document registration, amendment, or export"| N13
    N13 --> N14
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N12,N13,N14 lazy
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

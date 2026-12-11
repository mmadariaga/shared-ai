# `sai-1-spec-proposal-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 34.8k; with every on-demand file: 60.3k. |
| Card | `sai/commands/spec/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/spec/steps/{common,research,proposal,specs,validation}.md` |
| Binding | `sai/orchestration/workers/bindings/spec-worker.md` |
| Dispatched by | [spec segment](../coordinators/plan-spec-segment.md) |

## Role

Writes the normative translation of a change document: `proposal.md` and the
capability delta specs. Never design, tasks, code, or git. Lives for the whole
spec segment; each message serves one step pointer.

## Flow

**Prompts:** Always loaded: 51.3k; with every on-demand file: 76.8k.

```mermaid
flowchart TD
    subgraph WC["plan/worker-common.md (5.4k) › § Lifetime / § Messages"]
        R["First dispatch: return event: ready"] --> M["Task: --report-dir · Active step pointer · brief"]
    end
    M --> IN
    subgraph SW["spec/worker.md (7.1k)"]
        IN{"§ Intake (spec-intake)<br/>mode?"}
        IN -->|Creation| CR["document_file = only input<br/>¶ No-specs declaration → proposal only, skip_specs: true"]
        IN -->|Refinement| RF["Existing artifacts + feedback file"]
        CR & RF --> OR["issue-origin-preservation:<br/>backlog_origin, explore_origin → .openspec.yaml"]
    end
    OR --> RS
    subgraph STEPS["spec/steps/*.md (one per pointer)"]
        RS["🔗 research.md (1.8k)<br/>§ Research guide → budget-explorer"] --> PR["steps/proposal.md (1.9k)"]
        PR --> SP["specs.md (2.3k)<br/>§ Exact values in scenarios"]
        SP --> VA["validation.md (2.8k)<br/>§ Cited-path gate · § Completion"]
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

Root: `sai/commands/spec/worker.md`, installed as `sai/commands/spec/worker.md`. Always loaded: 34.8k; with every on-demand file: 60.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 12 nodes, 3 conditional, 2 skills, 0 unresolved, 60.4k chars
sai/commands/spec/worker.md  (7.1k)
  sai/commands/plan/worker-common.md  (5.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/worker-report-author.md  (2.6k)
      sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/bounded-dispatch-retry.md  (1.8k)
  sai/commands/spec/steps/common.md  (6.3k)
    sai/policies/glossary-format.md  (2.4k)
    [skill] budget-ro
  sai/policies/issue-origin-preservation.md  (3.7k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/stage-machine-documents.md  (10.0k)
      ? sai/policies/stage-machine.md  (12.5k)
```

```mermaid
flowchart LR
    N0["commands/spec/worker.md (7.1k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (5.4k)<br/>plan worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/bounded-dispatch-retry.md (1.8k)<br/>subagent dispatch retries"]
        N7["commands/spec/steps/common.md (6.3k)<br/>spec step rules"]
        N8["policies/glossary-format.md (2.4k)<br/>GLOSSARY.md format"]
        N9["🔗 budget-ro skill"]
        N10["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N11["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N12["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N13["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N4 --> N5
    N0 --> N6
    N0 --> N7
    N7 --> N8
    N7 --> N9
    N0 --> N10
    N10 -.->|"before reading a tool result"| N11
    N10 -.->|"document registration, amendment, or export"| N12
    N12 --> N13
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N11,N12,N13 lazy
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

# `sai-1-spec-proposal-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 31.7k; with every on-demand file: 38.4k. |
| Card | `sai/commands/spec/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/spec/steps/{common,research,proposal,specs,validation}.md` |
| Binding | `sai/orchestration/workers/bindings/spec-worker.md` |
| Dispatched by | [spec segment](../coordinators/plan-spec-segment.md) |

## Role

Writes the normative translation of a change document: `proposal.md` and the
capability delta specs. Never design, tasks, code, or git. Lives for the whole
spec segment; each message serves one step pointer.

## Flow

**Prompts:** Always loaded: 18.7k; with every on-demand file: 18.7k.

```mermaid
flowchart TD
    subgraph WC["plan/worker-common.md (4.4k) › § Lifetime / § Messages"]
        M["Creation message: --report-dir · Active step pointer · brief<br/>later messages: continuations"]
    end
    M --> IN
    subgraph SW["spec/worker.md (6.4k)"]
        IN{"§ Intake (spec-intake)<br/>mode?"}
        IN -->|Creation| CR["document_file = only input<br/>¶ No-specs declaration → proposal only"]
        IN -->|Refinement| RF["Existing artifacts + feedback file"]
    end
    CR & RF --> RS
    subgraph STEPS["spec/steps/*.md (one per pointer)"]
        RS["🔗 research.md (1.9k)<br/>§ Research guide → budget-explorer"] --> PR["steps/proposal.md (1.7k)"]
        PR --> PM>"change-document.js plan-metadata<br/>origins, skip_specs → .openspec.yaml;<br/>with --proposal: Request Additional Notes"]
        PM --> SP["specs.md (2.3k)<br/>§ Exact values in scenarios"]
        SP --> VA["validation.md (2.1k)<br/>Spec proof per worker-common § Messages<br/>§ Completion: summary, warnings"]
    end
    RS -.-> RH["§ Research hand-over<br/>explorer reports + annotations → research_files"]
    VA --> DN["Done: proposal.md and specs pass § Verification,<br/>validation report saved"]
    M -.->|"fix round / answer<br/>(no pointer)"| FX["Correct exactly the listed findings"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class RS subagent
```

`steps/common.md` stays in force throughout: § Verification (`proposal.md`
non-empty, the Spec checks — `openspec validate` covers spec files, scenarios,
and `skip_specs` — the write surface) with **Rule #1 — Proposal-to-spec
self-consistency gate** and **Rule #2 — Source-grounding of spec-pinned
literals**. `glossary-format.md` loads before a term is written and
`bounded-dispatch-retry.md` before the first explorer dispatch.

**§ Write surface:** `proposal.md`, `specs/**`, `.openspec.yaml` (origins,
`skip_specs`, through `plan-metadata`), and the index and context files under
`docs/glossary/` for resolved terms, with the deletion of the old root
`GLOSSARY.md` once `glossary-migration.md` moved its terms. The glossary facts
go in `notes`.

> **Links:** [budget-explorer](budget-explorer.md) ·
> [spec segment](../coordinators/plan-spec-segment.md)

## Report

`plan/worker-common.md` § Report: the shape `worker-report-validator.js validate
--help --command spec` gives: `status`, `summary`, `changed_files`, `step_ids`,
`warnings`, `notes` (+ `question`, `options` on `needs_input`), plus
`research_files` on `completed` and `verification_receipts` on validation
reports.

## Load tree

Root: `sai/commands/spec/worker.md`, installed as `sai/commands/spec/worker.md`. Always loaded: 31.7k; with every on-demand file: 38.4k.

Raw `fetch.js` output:

```text
graph: 1 entries, 10 nodes, 3 conditional, 1 skills, 0 unresolved, 38.3k chars
sai/commands/spec/worker.md  (6.4k)
  sai/commands/plan/worker-common.md  (4.4k)
    sai/policies/tool-resolution.md  (8.0k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
  sai/commands/spec/steps/common.md  (4.7k)
    [skill] budget-ro
    ? sai/policies/glossary-format.md  (2.4k)
    ? sai/policies/glossary-migration.md  (2.5k)
    ? sai/policies/bounded-dispatch-retry.md  (1.8k)
  sai/policies/out-of-scope-fixes.md  (3.9k)
```

```mermaid
flowchart LR
    N0["commands/spec/worker.md (6.4k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (4.4k)<br/>plan worker rules"]
        N2["policies/tool-resolution.md (8.0k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/tool-source.md (1.6k)"]
        N5["commands/spec/steps/common.md (4.7k)<br/>spec step rules"]
        N6["🔗 budget-ro skill"]
        N10["policies/out-of-scope-fixes.md (3.9k)"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["policies/glossary-format.md (2.4k)<br/>glossary index format"]
        N8["policies/glossary-migration.md (2.5k)<br/>old GLOSSARY.md migration"]
        N9["policies/bounded-dispatch-retry.md (1.8k)<br/>subagent dispatch retries"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N2 --> N4
    N0 --> N5
    N5 --> N6
    N5 -.->|"before a glossary write"| N7
    N5 -.->|"a term to write while GLOSSARY.md exists"| N8
    N5 -.->|"first explorer dispatch"| N9
    N0 --> N10
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md)

## Links

| Node | Page |
|---|---|
| Spec segment (dispatcher) | [coordinators/plan-spec-segment.md](../coordinators/plan-spec-segment.md) |
| `budget-explorer` | [workers/budget-explorer.md](budget-explorer.md) |
| `budget-ro`, `token-efficient-languages` | [skills/budget.md](../skills/budget.md) · [skills/token-efficient-languages.md](../skills/token-efficient-languages.md) |

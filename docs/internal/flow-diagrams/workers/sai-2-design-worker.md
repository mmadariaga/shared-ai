# `sai-2-design-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 18.9k; with every on-demand file: 18.9k. |
| Card | `sai/commands/design/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/design/steps/{common,research,design,tasks}.md` |
| Binding | `sai/orchestration/workers/bindings/design-worker.md` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md); continued by the [`/sai-plan` coordinator](../coordinators/sai-plan.md) plan stage |

## Role

Writes the technical design of an approved change: `design.md` (with its
`path :: signature` Target State) and `tasks.md`. The plan RED writes tests and
stubs from them. Under `no`, it validates the integrated result before Design
closes; otherwise it stays for the expert contrast and related technical feedback.

## Flow

**Prompts:** Always loaded: 35.5k; with every on-demand file: 35.5k.

```mermaid
flowchart TD
    R["Creation message: --report-dir · Active step pointer · brief"] --> IN
    subgraph DW["design/worker.md (5.9k)"]
        IN["§ Intake (design-intake)<br/>¶ Approve the specs → .openspec.yaml"]
    end
    IN --> RS
    subgraph STEPS["design/steps/*.md (one per pointer)"]
        RS["research.md (4.7k)<br/>§ Inherited research (pointers) · § Codebase research (delegated)"]
        RS --> DS["steps/design.md (9.5k)<br/>§ Target State (authored first) · § Generate design.md"]
        DS -.-> SPP{"§ Spec-problem handling during design<br/>contradiction in proposal/specs?"}
        SPP -->|"coordinator answers in-place"| AM["Amend proposal / specs + audit entry"]
        DS --> TK["steps/tasks.md (15.4k)<br/>§ Open Questions gate → § Generate tasks.md<br/>§ File Manifest fold · § Commit atomicity"]
        TK --> CPG["Run Design checks and include proof"]
    end
    CPG --> DN["§ Done"]
    DN -.->|"fix: step untestable"| CC["§ Closure criteria on request<br/>Scenarios → Closure criterion"]
    DN -.->|"expert enabled"| EF["§ Expert feedback (plan stage)<br/>one contrast, edit nothing"]
    DN -.->|"expert no, after applicable write-back"| FIN["Run integrated validation and return proof"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class RS subagent
```

**§ Write surface:** `design.md`, `tasks.md`, the approval keys of
`.openspec.yaml`, and `proposal.md` / `specs/**` only after an `in-place` answer.

> **Links:** [budget-explorer](budget-explorer.md) ·
> [budget-subagent](budget-subagent.md) (loaded through the `budget` skill) ·
> [sai-2-red-worker](sai-2-red-worker.md) (consumes the Target State) ·
> [sai-expert-worker](sai-expert-worker.md) (source of the change list)

## Load tree

Root: `sai/commands/design/worker.md`, installed as `sai/commands/design/worker.md`. Always loaded: 18.9k; with every on-demand file: 18.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 5 nodes, 0 conditional, 2 skills, 0 unresolved, 18.9k chars
sai/commands/design/worker.md  (5.9k)
  sai/commands/plan/worker-common.md  (4.0k)
  sai/commands/design/steps/common.md  (3.8k)
    sai/policies/glossary-format.md  (2.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] budget
```

```mermaid
flowchart LR
    N0["commands/design/worker.md (5.9k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (4.0k)<br/>plan worker rules"]
        N2["commands/design/steps/common.md (3.8k)<br/>design step rules"]
        N3["policies/glossary-format.md (2.4k)<br/>GLOSSARY.md format"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 budget skill"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
```

> **Links:** [budget](../skills/budget.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Design segment, `/sai-plan` coordinator | [plan-design-segment.md](../coordinators/plan-design-segment.md) · [sai-plan.md](../coordinators/sai-plan.md) |
| `sai-2-red-worker` | [workers/sai-2-red-worker.md](sai-2-red-worker.md) |
| `budget-explorer`, `budget-subagent` | [budget-explorer](budget-explorer.md) · [budget-subagent](budget-subagent.md) |
| `budget`, `token-efficient-languages` skills | [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |

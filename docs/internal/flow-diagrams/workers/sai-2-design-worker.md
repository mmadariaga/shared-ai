# `sai-2-design-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 24.9k; with every on-demand file: 24.9k. |
| Card | `sai/commands/design/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/design/steps/{common,research,design,tasks}.md` |
| Binding | `sai/orchestration/workers/bindings/design-worker.md` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md); continued by the [`/sai-plan` coordinator](../coordinators/sai-plan.md) plan stage |

## Role

Writes the technical design of an approved change: `design.md` (with its
`path :: signature` Target State) and `tasks.md`. The plan RED writes tests and
stubs from them. Lives until the plan stage closes, because it answers the
expert's change list.

## Flow

**Prompts:** Always loaded: 70.0k; with every on-demand file: 167.8k.

```mermaid
flowchart TD
    R["ready"] --> IN
    subgraph DW["design/worker.md (5.2k)"]
        IN["§ Intake (design-intake)<br/>¶ Approve the specs → .openspec.yaml"]
    end
    IN --> RS
    subgraph STEPS["design/steps/*.md (one per pointer)"]
        RS["research.md (5.2k)<br/>§ Inherited research (pointers) · § Codebase research (delegated)"]
        RS --> DS["steps/design.md (9.5k)<br/>§ Target State (authored first) · § Generate design.md"]
        DS -.-> SPP{"§ Spec-problem handling during design<br/>contradiction in proposal/specs?"}
        SPP -->|"coordinator answers in-place"| AM["Amend proposal / specs + audit entry"]
        DS --> TK["steps/tasks.md (15.7k)<br/>§ Open Questions gate → § Generate tasks.md<br/>§ File Manifest fold · § Commit atomicity"]
        TK --> CPG["§ Cited-path existence gate (blocking)"]
    end
    CPG --> DN["§ Done"]
    DN -.->|"fix: step untestable"| CC["§ Closure criteria on request<br/>Scenarios → Closure criterion"]
    DN -.->|"plan stage"| EF["§ Expert feedback (plan stage)<br/>accept / reject per change, edit nothing"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class RS subagent
```

**§ Write surface:** `design.md`, `tasks.md`, the approval keys of
`.openspec.yaml`, and `proposal.md` / `specs/**` only after an `in-place` answer.

> **Links:** [budget-explorer](budget-explorer.md) ·
> [budget-subagent](budget-subagent.md) (loaded through the `budget` skill) ·
> [sai-2-red-worker](sai-2-red-worker.md) (consumes the Target State) ·
> [sai-adversarial-expert-review-worker](sai-adversarial-expert-review-worker.md) (source of the change list)

## Load tree

Root: `sai/commands/design/worker.md`, installed as `sai/commands/design/worker.md`. Always loaded: 24.9k; with every on-demand file: 24.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 7 nodes, 0 conditional, 2 skills, 0 unresolved, 25.1k chars
sai/commands/design/worker.md  (5.2k)
  sai/commands/plan/worker-common.md  (5.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/worker-report-author.md  (2.6k)
      sai/policies/tool-call-notes.md  (2.7k)
  sai/commands/design/steps/common.md  (3.8k)
    sai/policies/glossary-format.md  (2.4k)
    [skill] budget
```

```mermaid
flowchart LR
    N0["commands/design/worker.md (5.2k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (5.4k)<br/>plan worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["commands/design/steps/common.md (3.8k)<br/>design step rules"]
        N7["policies/glossary-format.md (2.4k)<br/>GLOSSARY.md format"]
        N8["🔗 budget skill"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N4 --> N5
    N0 --> N6
    N6 --> N7
    N6 --> N8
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

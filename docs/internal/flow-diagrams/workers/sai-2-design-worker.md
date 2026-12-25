# `sai-2-design-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 23.1k; with every on-demand file: 23.1k. |
| Card | `sai/commands/design/worker.md` → `sai/commands/plan/worker-common.md` |
| Steps | `sai/commands/design/steps/{common,research,design}.md` |
| Binding | `sai/orchestration/workers/bindings/design-worker.md` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md); a fresh worker for the expert contrast, created by the [`/sai-plan` coordinator](../coordinators/sai-plan.md) plan stage |

## Role

Design-lite: writes the approach decisions of an approved change in `design.md`
(Decisions and Risks / Trade-offs, no signatures) and delivers a verified Test
Command and provisional `tasks.md`. Plan RED then decides the interfaces, writes
stubs and tests, and completes `tasks.md`. Design is disposed on delivery and waits
for nothing; the expert contrast uses a fresh worker.

## Flow

**Prompts:** Always loaded: 20.0k; with every on-demand file: 20.0k.

```mermaid
flowchart TD
    R["Creation message: --report-dir · Active step pointer · brief"] --> IN
    subgraph DW["design/worker.md (5.6k)"]
        IN["§ Intake (design-intake)<br/>¶ Approve the specs → .openspec.yaml"]
    end
    IN --> RS
    subgraph STEPS["design/steps/*.md (one per pointer)"]
        RS["research.md (4.7k)<br/>§ Inherited research (pointers) · § Codebase research (delegated)"]
        RS --> DS["steps/design.md (9.7k)<br/>§ Generate design.md"]
        DS -.-> SPP{"§ Spec-problem handling during design<br/>contradiction in proposal/specs?"}
        SPP -->|"coordinator answers in-place"| AM["Amend proposal / specs + audit entry"]
        DS --> TC["§ Verify the Test Command<br/>test-select.js, run until it finds tests"]
        TC --> PT["§ Provisional tasks.md<br/>group scenario titles or preserve finished steps on resume"]
        PT --> CPG["Run Design checks and include proof"]
    end
    CPG --> DN["§ Done"]
    DN --> DL["§ Delivery<br/>Test Command in notes · disposed on delivery"]
    DL -.->|"expert enabled: a fresh worker"| EF["§ Expert contrast (a fresh worker)<br/>one contrast, edit nothing"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class RS subagent
```

**§ Write surface:** `design.md`, the approval keys of
`.openspec.yaml`, and `proposal.md` / `specs/**` only after an `in-place` answer.

> **Links:** [budget-explorer](budget-explorer.md) ·
> [budget-subagent](budget-subagent.md) (loaded through the `budget` skill) ·
> [sai-2-red-worker](sai-2-red-worker.md) (decides the interfaces and completes `tasks.md`) ·
> [sai-expert-worker](sai-expert-worker.md) (source of the change list)

## Load tree

Root: `sai/commands/design/worker.md`, installed as `sai/commands/design/worker.md`. Always loaded: 23.1k; with every on-demand file: 23.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 6 nodes, 0 conditional, 2 skills, 0 unresolved, 23.0k chars
sai/commands/design/worker.md  (5.6k)
  sai/commands/plan/worker-common.md  (4.3k)
  sai/commands/design/steps/common.md  (4.1k)
    sai/policies/glossary-format.md  (2.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] budget
  sai/policies/out-of-scope-fixes.md  (3.9k)
```

```mermaid
flowchart LR
    N0["commands/design/worker.md (5.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/plan/worker-common.md (4.3k)<br/>plan worker rules"]
        N2["commands/design/steps/common.md (4.1k)<br/>design step rules"]
        N3["policies/glossary-format.md (2.4k)<br/>glossary index format"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 budget skill"]
        N7["policies/out-of-scope-fixes.md (3.9k)"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N0 --> N7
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

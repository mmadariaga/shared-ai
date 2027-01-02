# `sai-2-design-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 35.5k; with every on-demand file: 35.5k. |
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

Root: `sai/commands/design/worker.md`, installed as `sai/commands/design/worker.md`. Always loaded: 35.5k; with every on-demand file: 35.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 9 nodes, 0 conditional, 2 skills, 0 unresolved, 35.3k chars
sai/commands/design/worker.md  (5.6k)
  sai/commands/plan/worker-common.md  (4.4k)
    sai/policies/tool-resolution.md  (8.0k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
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
        N1["commands/plan/worker-common.md (4.4k)<br/>plan worker rules"]
        N2["policies/tool-resolution.md (8.0k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/tool-source.md (1.6k)"]
        N5["commands/design/steps/common.md (4.1k)<br/>design step rules"]
        N6["policies/glossary-format.md (2.4k)<br/>glossary index format"]
        N7["policies/remember.md (2.8k)<br/>standing session rules"]
        N8["🔗 token-efficient-languages skill"]
        N9["🔗 budget skill"]
        N10["policies/out-of-scope-fixes.md (3.9k)"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N2 --> N4
    N0 --> N5
    N5 --> N6
    N5 --> N7
    N7 --> N8
    N5 --> N9
    N0 --> N10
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

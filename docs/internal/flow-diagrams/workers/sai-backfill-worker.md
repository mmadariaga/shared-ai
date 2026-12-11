# `sai-backfill-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Card | `sai/commands/backfill/worker.md` → `sai/commands/backfill/instructions.md` |
| Binding | `sai/orchestration/workers/bindings/backfill-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Steps 3 and 6; `/sai-backfill`, `/sai-archive` *(not yet diagrammed)* |

## Role

Reconstructs `proposal.md`, capability specs, and `.openspec.yaml` from an
implemented diff (and, under Direct Build, the change document). The procedure
is read-only: drafts travel as transfer-file references, and the worker writes
the repository only on an explicit execute order.

## Flow

```mermaid
flowchart TD
    R["ready"] --> ENV
    subgraph BW["backfill/worker.md"]
        ENV{"§ Invocation Envelope<br/>first line?"}
        ENV -->|"--direct-build-prepare"| DBP["Verify document hash<br/>direct_build_mode: prepare"]
        ENV -->|"ordinary"| ORD["/sai-backfill route"]
        ENV -->|"--fix-delta-headers"| FDH["§ Delta header fix continuation"]
        DBP & ORD --> TP["§ Technical procedure<br/>instructions.md Phases 1–6 (read-only)"]
    end
    TP --> PH
    subgraph INS["backfill/instructions.md"]
        PH["§ Phase 1: Diff Source Selection → § Phase 2: Optional Intent Capture<br/>→ § Intent Reconciliation → § Phase 3: Interview<br/>→ § Phase 4: Conflict Detection → § Phase 5: Change Name Confirmation"]
        PH --> P6["§ Phase 6: Draft Composition<br/>6a .openspec.yaml · 6b proposal.md · 6c capability specs"]
    end
    P6 --> DT
    subgraph BW2["backfill/worker.md"]
        DT["§ Draft transfer<br/>scenario-preservation → transfer.js put → draft_references"]
        DT --> C1["completed report (no draft content)"]
        C1 -.->|"--direct-build-execute order"| EX["§ Direct Build (unattended) execution continuation<br/>validate order → write exactly the drafts"]
    end
    TP -.->|"each ask"| NI["needs_input report<br/>(unattended: none, routed to validation)"]
```

**§ Absolute mutation prohibition outside Direct Build (unattended) execution:**
outside the execute order, git reads only.

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [budget](../skills/budget.md) (explorers for the interview)

## Load tree

```text
sai/commands/backfill/worker.md  (14.8k)
  sai/policies/verified-precondition-handback.md  (1.8k)
  sai/policies/worker-report-transport.md  (12.1k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/bounded-dispatch-retry.md  (1.8k)
  [skill] budget
  sai/commands/backfill/instructions.md  (30.5k)
    sai/policies/issue-origin-preservation.md  (3.7k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  sai/policies/scenario-preservation.md  (3.2k)
  sai/policies/backfill-draft-validation.md  (3.8k)
```

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `budget`, `token-efficient-languages` | [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |
| `/sai-backfill`, `/sai-archive` coordinators | *(not yet diagrammed)* |

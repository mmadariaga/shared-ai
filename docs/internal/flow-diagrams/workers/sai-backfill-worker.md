# `sai-backfill-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 70.2k; with every on-demand file: 85.2k. |
| Card | `sai/commands/backfill/worker.md` → `sai/commands/backfill/instructions.md` |
| Binding | `sai/orchestration/workers/bindings/backfill-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Steps 3 and 6; [`/sai-backfill`](../commands/sai-backfill.md) (ordinary route); [`/sai-archive`](../commands/sai-archive.md) (`--fix-delta-headers`, once per run) |

## Role

Reconstructs `proposal.md`, capability specs, and `.openspec.yaml` from an
implemented diff (and, under Direct Build, the change document). The procedure
is read-only: drafts travel as transfer-file references, and the worker writes
the repository only on an explicit execute order.

## Flow

**Prompts:** Always loaded: 44.5k; with every on-demand file: 44.5k.

```mermaid
flowchart TD
    R["Creation message: --report-dir (+ --transfer-dir) + envelope"] --> ENV
    subgraph BW["backfill/worker.md (14.0k)"]
        ENV{"§ Invocation Envelope<br/>first line?"}
        ENV -->|"--direct-build-prepare"| DBP["Verify document hash<br/>direct_build_mode: prepare"]
        ENV -->|"ordinary"| ORD["🔗 /sai-backfill route"]
        ENV -->|"--fix-delta-headers"| FDH["🔗 § Delta header fix continuation<br/>/sai-archive CLI content failure"]
        DBP & ORD --> TP["§ Technical procedure<br/>instructions.md (30.5k) Phases 1–6 (read-only)"]
    end
    TP --> PH
    subgraph INS["backfill/instructions.md (30.5k)"]
        PH["§ Phase 1: Diff Source Selection → § Phase 2: Optional Intent Capture<br/>→ § Intent Reconciliation → § Phase 3: Interview<br/>→ § Phase 4: Conflict Detection → § Phase 5: Change Name Confirmation"]
        PH --> P6["§ Phase 6: Draft Composition<br/>6a .openspec.yaml · 6b proposal.md · 6c capability specs"]
    end
    P6 --> DT
    subgraph BW2["backfill/worker.md (14.0k)"]
        DT["§ Draft transfer<br/>scenario-preservation → subagent-reports.js put → draft_references"]
        DT --> C1["completed report (no draft content)"]
        C1 -.->|"--direct-build-execute order"| EX["§ Direct Build (unattended) execution continuation<br/>validate order → write exactly the drafts"]
    end
    TP -.->|"each ask"| NI["needs_input report<br/>(unattended: none, routed to validation)"]
```

**§ Absolute mutation prohibition outside Direct Build (unattended) execution:**
outside the execute order, git reads only.

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [`/sai-backfill`](../commands/sai-backfill.md) (ordinary route) ·
> [`/sai-archive`](../commands/sai-archive.md) (delta header fix) ·
> [budget](../skills/budget.md) (explorers for the interview)

## Load tree

Root: `sai/commands/backfill/worker.md`, installed as `sai/commands/backfill/worker.md`. Always loaded: 70.2k; with every on-demand file: 85.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 14 nodes, 4 conditional, 2 skills, 0 unresolved, 85.2k chars
sai/commands/backfill/worker.md  (14.0k)
  sai/policies/subagent-worker.md  (3.0k)
    sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/bounded-dispatch-retry.md  (1.8k)
  [skill] budget
  sai/commands/backfill/instructions.md  (30.5k)
    sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/policies/stage-machine-documents.md  (4.3k)
        ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/tool-results.md  (3.0k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  sai/policies/scenario-preservation.md  (3.2k)
  sai/policies/backfill-draft-validation.md  (4.0k)
  ? sai/policies/verified-precondition-handback.md  (1.8k)
```

```mermaid
flowchart LR
    N0["commands/backfill/worker.md (14.0k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/subagent-worker.md (3.0k)<br/>save a report and end the turn"]
        N2["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/bounded-dispatch-retry.md (1.8k)<br/>subagent dispatch retries"]
        N5["🔗 budget skill"]
        N6["commands/backfill/instructions.md (30.5k)<br/>backfill phases"]
        N7["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N11["policies/remember.md (2.8k)<br/>standing session rules"]
        N12["🔗 token-efficient-languages skill"]
        N13["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N14["policies/backfill-draft-validation.md (4.0k)<br/>draft CLI validation"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N9["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N10["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N15["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
    end
    N0 --> N1
    N1 --> N2
    N0 --> N3
    N0 --> N4
    N0 --> N5
    N0 --> N6
    N6 --> N7
    N7 -.->|"document registration, amendment, or export"| N8
    N8 --> N9
    N6 -.->|"before reading a tool result"| N10
    N0 --> N11
    N11 --> N12
    N0 --> N13
    N0 --> N14
    N0 -.->|"before an improvised hand-back"| N15
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N10,N15 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `budget`, `token-efficient-languages` | [budget](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |
| `/sai-backfill` | [commands/sai-backfill.md](../commands/sai-backfill.md) |
| `/sai-archive` (delta header fix) | [commands/sai-archive.md](../commands/sai-archive.md) |

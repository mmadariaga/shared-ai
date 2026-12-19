# `sai-backfill-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 15.3k; with every on-demand file: 80.8k. |
| Card | `sai/commands/backfill/worker.md` (router) → `instructions.md`, `steps/delta-header-fix.md`, or `steps/direct-build-execute.md` |
| Binding | `sai/orchestration/workers/bindings/backfill-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Steps 3 and 6; [`/sai-backfill`](../commands/sai-backfill.md) (ordinary route); [`/sai-archive`](../commands/sai-archive.md) (`--fix-delta-headers`, once per run) |

## Role

Reconstructs `proposal.md`, capability specs, and `.openspec.yaml` from an
implemented diff (and, under Direct Build, the change document). A pasted or
verified crystallized change document is accepted only when dispatchable and
supplies the intent questions' answers, omitting the intent, fixed, adaptive,
reconciliation, and name-confirmation asks; generic backfill keeps them. The
procedure is read-only: drafts travel as transfer-file references, and the
worker writes the repository only on an explicit execute order.

## Flow

**Prompts:** Always loaded: 39.1k; with every on-demand file: 39.1k.

```mermaid
flowchart TD
    R["Message: --report-dir · --report-file · chat-language lines<br/>(+ --transfer-dir) + envelope"] --> ENV
    subgraph BW["backfill/worker.md (6.3k)"]
        ENV{"§ Invocation Envelope<br/>strip chat-language and --transfer-dir lines;<br/>first remaining line?"}
        ENV -->|"--direct-build-prepare (creation)"| DBP>"change-document.js verify-file<br/>(document hash)"]
        ENV -->|"no marker (/sai-backfill)"| ORD["ordinary route"]
        ENV -->|"--fix-delta-headers (creation, /sai-archive)"| FDH[["steps/delta-header-fix.md (2.2k)<br/>reclassify cited headers → corrected_specs"]]
        ENV -->|"--direct-build-execute (continuation)"| EX[["steps/direct-build-execute.md (3.3k)<br/>order checks → validate-backfill-drafts.js write"]]
        DBP & ORD --> TP["Fetch? instructions.md (27.3k)"]
    end
    TP --> CLS
    subgraph INS["backfill/instructions.md (27.3k)"]
        CLS["§ Envelope Classification<br/>invocation.js backfill --input-file<br/>options · explicit name · pasted/reference document or generic<br/>dispatchable check, or refusal before the diff source"]
        CLS --> PH["§ Phase 1: Diff Source Selection → § Phase 2: Optional Intent Capture<br/>→ § Intent Reconciliation → § Phase 3: Interview<br/>→ § Phase 4: Conflict Detection (diff in &lt;helper-dir&gt;/diff.patch)<br/>→ § Phase 5: Change Name Confirmation"]
        PH --> P6["§ Phase 6: Draft Composition<br/>6a .openspec.yaml · 6b proposal.md · 6c capability specs<br/>(literals: validate --help)"]
    end
    P6 --> DT
    subgraph BW2["backfill/worker.md (6.3k)"]
        DT["§ Draft transfer<br/>subagent-reports.js put → validate-backfill-drafts.js validate<br/>(author check, until ok) → draft_references"]
        DT --> C1["completed report (no draft content)"]
    end
    TP -.->|"each ask"| NI["needs_input report<br/>(unattended: none)"]
```

**§ Write scope:** outside an authorized execute order, git reads only; outside the
repository, transfer files through `put`, tool input files, the request-body file,
and the helper's diff file.

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [`/sai-backfill`](../commands/sai-backfill.md) (ordinary route) ·
> [`/sai-archive`](../commands/sai-archive.md) (delta header fix) ·
> [budget-ro](../skills/budget.md) (explorers for the conflict scan)

## Load tree

Root: `sai/commands/backfill/worker.md`, installed as `sai/commands/backfill/worker.md`. Always loaded: 15.3k; with every on-demand file: 80.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 15 nodes, 11 conditional, 2 skills, 0 unresolved, 80.9k chars
sai/commands/backfill/worker.md  (6.3k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/bounded-dispatch-retry.md  (1.8k)
  [skill] budget-ro
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  ? sai/policies/verified-precondition-handback.md  (1.8k)
  ? sai/commands/backfill/instructions.md  (27.3k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/change-document-format.md  (7.9k)
      ? sai/policies/block-hygiene-judgment.md  (3.4k)
        ? sai/policies/stage-machine-documents.md  (4.3k)
          ? sai/policies/stage-machine.md  (5.9k)
            ? sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/issue-origin-preservation.md  (3.7k)
  ? sai/commands/backfill/steps/delta-header-fix.md  (2.2k)
  ? sai/commands/backfill/steps/direct-build-execute.md  (3.3k)
```

```mermaid
flowchart LR
    N0["commands/backfill/worker.md (6.3k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/bounded-dispatch-retry.md (1.8k)<br/>subagent dispatch retries"]
        N3["🔗 budget-ro skill"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N7["commands/backfill/instructions.md (27.3k)<br/>backfill phases"]
        N8["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N9["policies/change-document-format.md (7.9k)<br/>change document format"]
        N10["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N11["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N12["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N13["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N14["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N15["commands/backfill/steps/delta-header-fix.md (2.2k)<br/>archive header fix"]
        N16["commands/backfill/steps/direct-build-execute.md (3.3k)<br/>Direct Build execute order"]
    end
    N0 --> N1
    N0 --> N2
    N0 --> N3
    N0 --> N4
    N4 --> N5
    N0 -.->|"before an improvised hand-back"| N6
    N0 -.->|"no marker or --direct-build-prepare"| N7
    N7 -.->|"before reading a tool result"| N8
    N7 -.->|"on demand"| N9
    N9 -.->|"a check flags a line"| N10
    N10 -.->|"document registration, amendment, or export"| N11
    N11 --> N12
    N12 --> N13
    N7 -.->|"6a, an origin is known"| N14
    N0 -.->|"--fix-delta-headers"| N15
    N0 -.->|"--direct-build-execute"| N16
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N7,N8,N9,N10,N11,N12,N13,N14,N15,N16 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `budget-ro`, `token-efficient-languages` | [budget-ro](../skills/budget.md) · [token-efficient-languages](../skills/token-efficient-languages.md) |
| `/sai-backfill` | [commands/sai-backfill.md](../commands/sai-backfill.md) |
| `/sai-archive` (delta header fix) | [commands/sai-archive.md](../commands/sai-archive.md) |

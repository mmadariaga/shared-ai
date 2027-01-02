# `sai-direct-build-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 33.8k; with every on-demand file: 40.5k. |
| Card | `sai/commands/direct-build/worker.md` → `sai/commands/implement/worker-common.md` |
| Binding | `sai/orchestration/workers/bindings/direct-build-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [Direct Build coordinator](../coordinators/direct-build-run.md); POC lane of [`/sai-explore`](../commands/sai-explore.md) (`--no-specs`) |

## Role

Implements a change straight from its change document: no `design.md`, no
`tasks.md`, no conversation context. Lives for the whole slice and is continued
with findings, expert-change lists, decision-record orders, and one glossary
order. Never commits, never reviews its own work, never talks to the user.

## 1. Lifecycle

**Prompts:** Always loaded: 9.7k; with every on-demand file: 9.7k.

```mermaid
flowchart TD
    T["Creation message: --report-dir + task envelope<br/>direct-build/worker.md (9.7k)"]
    T --> CL["Strip the chat-language lines;<br/>summary and question in that language"]
    CL --> M{"First line"}
    M -->|"--direct-build"| VER>"change-document.js verify-file<br/>--document-file + --document-hash"]
    VER -->|no| F["failed, no changes"]
    VER -->|yes| IMP["🔗 Implement from the document<br/>(section 2)"]
    M -->|"--direct-build --no-specs"| POC["POC: read/write only under --work-root<br/>(isolated worktree), nothing verified"]
    IMP --> REP["Terminal report:<br/>completed | failed | cancelled | needs_input<br/>+ changed_files union"]
    POC --> REP
    REP --> W{"Next continuation"}
    W -->|finding list| FIX["Apply exactly the listed corrections<br/>(a failing-test finding: rerun until it passes)"] --> REP
    W -->|expert-change list| VRD["Answer accept / reject per change<br/>(edit nothing)"] --> REP
    W -->|decision-record order| DR["Write the listed ADR/DDR records + index"] --> REP
    W -->|glossary order| GL["Write the new and redefined terms under docs/glossary/<br/>(none when dirty, ignored, or no term); facts in summary"] --> REP
    W -->|dispose| DISP["Disposed by the coordinator"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DR,GL lazy
```

> **Links:** [section 2](#2-implementation-scope)

## 2. Implementation scope

**Prompts:** Always loaded: 9.7k; with every on-demand file: 9.7k.

```mermaid
flowchart LR
    DOC["Change document<br/>read as direct-build/worker.md (9.7k) says"] --> IN["In scope:<br/>Capabilities, Scope,<br/>Implementation notes I1..In,<br/>Edge cases E1..En"]
    DOC --> CTX["Context only:<br/>Out-of-scope implementation notes,<br/>Research leads, Additional notes,<br/>SAI_LEARNINGS.md"]
    DOC --> NO["Never:<br/>design.md / tasks.md,<br/>anticipatory code for later slices"]
```

## Report

The report format is the `direct-build` role of
`node sai/tools/worker-report-validator.js validate --help --command direct-build`: a terminal report
with the `changed_files` union across all rounds of this instance, and
`resolved_change_name` once the document verified (omitted before that and on
`--no-specs`).

On the full route the report is saved into the file the coordinator names under `--report-dir`
(`sai/policies/subagent-worker.md`); the message ends with a closing line.

## Load tree

Root: `sai/commands/direct-build/worker.md`, installed as `sai/commands/direct-build/worker.md`. Always loaded: 33.8k; with every on-demand file: 40.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 11 nodes, 3 conditional, 1 skills, 0 unresolved, 40.4k chars
sai/commands/direct-build/worker.md  (9.7k)
  sai/commands/implement/worker-common.md  (3.6k)
    [skill] token-efficient-languages
    sai/policies/code-quality-priority-stack.md  (2.3k)
    sai/policies/tool-resolution.md  (8.0k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
  sai/policies/repository-artifact-scope.md  (1.5k)
  sai/policies/public-chat.md  (4.4k)
  ? sai/policies/verified-precondition-handback.md  (1.8k)
  ? sai/policies/glossary-format.md  (2.4k)
  ? sai/policies/glossary-migration.md  (2.5k)
```

```mermaid
flowchart LR
    N0["commands/direct-build/worker.md (9.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (3.6k)<br/>shared worker rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/code-quality-priority-stack.md (2.3k)<br/>quality rule priority"]
        N4["policies/tool-resolution.md (8.0k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/tool-source.md (1.6k)"]
        N7["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N8["policies/public-chat.md (4.4k)<br/>chat voice and language"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N9["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N10["policies/glossary-format.md (2.4k)<br/>glossary index format"]
        N11["policies/glossary-migration.md (2.5k)<br/>old GLOSSARY.md migration"]
    end
    N0 --> N1
    N1 --> N2
    N1 --> N3
    N1 --> N4
    N4 --> N5
    N4 --> N6
    N0 --> N7
    N0 --> N8
    N0 -.->|"before an improvised hand-back"| N9
    N0 -.->|"before a glossary write"| N10
    N0 -.->|"a term to write while GLOSSARY.md exists"| N11
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N9,N10,N11 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |
| `/sai-explore` POC lane | [commands/sai-explore.md](../commands/sai-explore.md) section 3 |

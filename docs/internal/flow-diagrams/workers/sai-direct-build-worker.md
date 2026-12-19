# `sai-direct-build-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 20.5k; with every on-demand file: 22.3k. |
| Card | `sai/commands/explore/direct-build-worker.md` → `sai/commands/implement/worker-common.md` |
| Binding | `sai/orchestration/workers/bindings/direct-build-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md); POC lane of [`/sai-explore`](../commands/sai-explore.md) (`--no-specs`) |

## Role

Implements a change straight from its change document: no `design.md`, no
`tasks.md`, no conversation context. Lives for the whole slice and is continued
with findings, expert-change lists, and decision-record orders. Never commits,
never reviews its own work, never talks to the user.

## 1. Lifecycle

**Prompts:** Always loaded: 8.6k; with every on-demand file: 8.6k.

```mermaid
flowchart TD
    T["Creation message: --report-dir + task envelope<br/>explore/direct-build-worker.md (8.6k)"]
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
    W -->|dispose| DISP["Disposed by the coordinator"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DR lazy
```

> **Links:** [section 2](#2-implementation-scope)

## 2. Implementation scope

**Prompts:** Always loaded: 8.6k; with every on-demand file: 8.6k.

```mermaid
flowchart LR
    DOC["Change document<br/>read as explore/direct-build-worker.md (8.6k) says"] --> IN["In scope:<br/>Capabilities, Scope,<br/>Implementation notes I1..In,<br/>Edge cases E1..En"]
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

Root: `sai/commands/explore/direct-build-worker.md`, installed as `sai/commands/explore/direct-build-worker.md`. Always loaded: 20.5k; with every on-demand file: 22.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 6 nodes, 1 conditional, 1 skills, 0 unresolved, 22.4k chars
sai/commands/explore/direct-build-worker.md  (8.6k)
  sai/commands/implement/worker-common.md  (4.3k)
    [skill] token-efficient-languages
    sai/policies/code-quality-priority-stack.md  (1.7k)
  sai/policies/repository-artifact-scope.md  (1.5k)
  sai/policies/public-chat.md  (4.4k)
  ? sai/policies/verified-precondition-handback.md  (1.8k)
```

```mermaid
flowchart LR
    N0["commands/explore/direct-build-worker.md (8.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (4.3k)<br/>shared worker rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N5["policies/public-chat.md (4.4k)<br/>chat voice and language"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
    end
    N0 --> N1
    N1 --> N2
    N1 --> N3
    N0 --> N4
    N0 --> N5
    N0 -.->|"before an improvised hand-back"| N6
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `/sai-explore` POC lane | [commands/sai-explore.md](../commands/sai-explore.md) section 3 |

# `sai-direct-build-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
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

```mermaid
flowchart TD
    C["Creation: ready prompt only"] --> R["Return event: ready"]
    R --> T["Continuation: task envelope"]
    T --> M{"First line"}
    M -->|"--direct-build"| VER{"--document-file + --document-hash<br/>verify?"}
    VER -->|no| F["failed, no changes"]
    VER -->|yes| IMP["🔗 Implement from the document<br/>(section 2)"]
    M -->|"--direct-build --no-specs"| POC["POC: read/write only under --work-root<br/>(isolated worktree), nothing verified"]
    IMP --> REP["Terminal report:<br/>completed | failed | cancelled | needs_input<br/>+ changed_files union"]
    POC --> REP
    REP --> W{"Next continuation"}
    W -->|finding list| FIX["Apply exactly the listed corrections<br/>(a failing-test finding: rerun until it passes)"] --> REP
    W -->|expert-change list| VRD["Answer accept / reject per change<br/>(edit nothing)"] --> REP
    W -->|decision-record order| DR["Write the listed ADR/DDR records + index"] --> REP
    W -->|runtime-repair note| RR["One reversible correction + its check"] --> REP
    W -->|dispose| DISP["Disposed by the coordinator"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DR lazy
```

> **Links:** [section 2](#2-implementation-scope)

## 2. Implementation scope

```mermaid
flowchart LR
    DOC["Change document"] --> IN["In scope:<br/>Capabilities, Scope,<br/>Implementation notes I1..In,<br/>Edge cases E1..En"]
    DOC --> CTX["Context only:<br/>Out-of-scope implementation notes,<br/>Research leads, Additional notes,<br/>SAI_LEARNINGS.md"]
    DOC --> NO["Never:<br/>design.md / tasks.md,<br/>anticipatory code for later slices"]
```

## Report

```yaml
status: completed|failed|cancelled|needs_input
summary: string
changed_files: string[]        # union across all rounds of this instance
resolved_change_name: string   # omitted before verification and on --no-specs
question: string               # needs_input only
options: {label, value}[]      # needs_input only
```

On the full route the report is a file under `--report-dir`
(`sai/policies/worker-report-transport.md`); the message returns its reference.

## Load tree

```text
sai/commands/explore/direct-build-worker.md  (10.4k)
  sai/commands/implement/worker-common.md  (5.5k)
    sai/policies/remember.md  (2.8k)
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/worker-report-author.md  (2.6k)
    sai/policies/worker-report-transport.md  (12.1k)
  sai/policies/verified-precondition-handback.md  (1.8k)
  sai/policies/public-chat.md  (7.1k)
```

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `/sai-explore` POC lane | [commands/sai-explore.md](../commands/sai-explore.md) section 3 |

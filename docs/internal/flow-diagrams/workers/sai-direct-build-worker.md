# `sai-direct-build-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 31.7k; with every on-demand file: 87.6k. |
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

**Prompts:** Always loaded: 10.5k; with every on-demand file: 10.5k.

```mermaid
flowchart TD
    C["Creation: ready prompt only<br/>explore/direct-build-worker.md (10.5k)"] --> R["Return event: ready"]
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

**Prompts:** Always loaded: 10.5k; with every on-demand file: 10.5k.

```mermaid
flowchart LR
    DOC["Change document<br/>read as explore/direct-build-worker.md (10.5k) says"] --> IN["In scope:<br/>Capabilities, Scope,<br/>Implementation notes I1..In,<br/>Edge cases E1..En"]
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

Root: `sai/commands/explore/direct-build-worker.md`, installed as `sai/commands/explore/direct-build-worker.md`. Always loaded: 31.7k; with every on-demand file: 87.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 14 nodes, 6 conditional, 1 skills, 0 unresolved, 87.7k chars
sai/commands/explore/direct-build-worker.md  (10.5k)
  sai/commands/implement/worker-common.md  (5.5k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/worker-report-author.md  (2.6k)
      sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/worker-report-transport.md  (11.7k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.7k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.2k)
  sai/policies/public-chat.md  (4.4k)
  ? sai/policies/verified-precondition-handback.md  (1.8k)
```

```mermaid
flowchart LR
    N0["commands/explore/direct-build-worker.md (10.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (5.5k)<br/>shared worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N5["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N6["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N13["policies/public-chat.md (4.4k)<br/>chat voice and language"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/worker-report-transport.md (11.7k)<br/>report file + hash transport"]
        N9["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N10["policies/stage-machine.md (12.7k)<br/>sai-state store and verbs"]
        N11["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N12["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
        N14["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N1 --> N5
    N1 --> N6
    N6 --> N7
    N1 -.->|"Direct Build, fix RED, GREEN reports"| N8
    N8 -.->|"progress report to a step machine"| N9
    N9 --> N10
    N8 -.->|"subagent operation or report receipt"| N11
    N8 -.->|"dispatching a budget agent"| N12
    N0 --> N13
    N0 -.->|"before an improvised hand-back"| N14
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N10,N11,N12,N14 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `/sai-explore` POC lane | [commands/sai-explore.md](../commands/sai-explore.md) section 3 |

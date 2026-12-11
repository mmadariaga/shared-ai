# `sai-archive-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 74.9k; with every on-demand file: 132.8k. |
| Card | `sai/commands/archive/worker.md` (+ `instructions.md`, `retirement-declaration.md`) |
| Binding | `sai/orchestration/workers/bindings/archive-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Step 8 and final commit; `/sai-archive` *(not yet diagrammed)* |

## Role

Never computes the archive plan: the coordinator runs `archive-plan.js` itself.
The worker authors the commit message from the staged diff and, on the Direct
Build route, executes the archive order the coordinator validated. It never
commits.

## Flow

**Prompts:** Always loaded: 74.9k; with every on-demand file: 132.8k.

```mermaid
flowchart TD
    R["ready"] --> ENV
    subgraph AW["archive/worker.md (12.6k)"]
        ENV{"§ Invocation<br/>first line?"}
        ENV -->|"--archive-commit-message"| MS["§ Message stretch<br/>read git diff --cached → message under commit-rules<br/>(body lines + closing line given)"]
        ENV -->|"--direct-build-execute"| EX["§ Direct Build (unattended) execute continuation"]
        ENV -->|other| F["failed (altered envelope)"]
        EX --> VO{"Order complete, pending,<br/>drafts only for the 2 no-specs destinations?"}
        VO -->|no| F
        VO -->|yes| PL>"Re-run archive-plan.js plan (read-only)<br/>fingerprint must match"]
        PL --> RUN["Sync specs, move to archive, stage owned paths<br/>(foreign-index-preservation)"]
    end
    MS --> REP1["completed: summary = the full message"]
    RUN --> REP2["completed: staged paths"]
```

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [safe-operations](../skills/safe-operations.md)

## Load tree

Root: `sai/commands/archive/worker.md`, installed as `sai/commands/archive/worker.md`. Always loaded: 74.9k; with every on-demand file: 132.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 19 nodes, 7 conditional, 1 skills, 0 unresolved, 132.9k chars
sai/commands/archive/worker.md  (12.6k)
  sai/policies/verified-precondition-handback.md  (1.8k)
  sai/policies/worker-report-transport.md  (12.1k)
    sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/stage-machine-steps.md  (5.6k)
      ? sai/policies/stage-machine.md  (12.5k)
    ? sai/policies/worker-report-author.md  (2.6k)
    ? sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/policies/worker-report-budget.md  (5.3k)
  sai/policies/public-chat.md  (7.1k)
  sai/commands/archive/instructions.md  (3.6k)
    sai/policies/tool-resolution.md  (7.7k)
    sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/policies/stage-machine-documents.md  (10.0k)
    ? sai/policies/tool-results.md  (3.0k)
  sai/commands/archive/retirement-declaration.md  (5.7k)
    sai/policies/command-execution.md  (5.1k)
  [skill] safe-operations
  sai/policies/commit-rules.md  (10.2k)
  sai/policies/foreign-index-preservation.md  (2.6k)
```

```mermaid
flowchart LR
    N0["commands/archive/worker.md (12.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N2["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N10["commands/archive/instructions.md (3.6k)<br/>archive plan tool"]
        N11["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N12["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N15["commands/archive/retirement-declaration.md (5.7k)<br/>retirement declaration"]
        N16["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N17["🔗 safe-operations skill"]
        N18["policies/commit-rules.md (10.2k)<br/>commit message rules"]
        N19["policies/foreign-index-preservation.md (2.6k)<br/>keep foreign staged entries"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N4["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N5["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N6["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N7["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N8["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N13["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N14["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 -.->|"progress report to a step machine"| N4
    N4 --> N5
    N2 -.->|"saving a report as a routed worker"| N6
    N2 -.->|"subagent operation or report receipt"| N7
    N2 -.->|"dispatching a budget agent"| N8
    N0 --> N9
    N0 --> N10
    N10 --> N11
    N10 --> N12
    N12 -.->|"document registration, amendment, or export"| N13
    N10 -.->|"before reading a tool result"| N14
    N0 --> N15
    N15 --> N16
    N0 --> N17
    N0 --> N18
    N0 --> N19
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N4,N5,N6,N7,N8,N13,N14 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-archive` coordinator | *(not yet diagrammed)* |

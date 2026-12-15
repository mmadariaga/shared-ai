# `sai-archive-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 69.2k; with every on-demand file: 116.6k. |
| Card | `sai/commands/archive/worker.md` (+ `instructions.md`, `retirement-declaration.md`) |
| Binding | `sai/orchestration/workers/bindings/archive-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Step 8 (execute order); [`/sai-archive`](../commands/sai-archive.md) post-archive commit gate (message stretch) |

## Role

Never computes the archive plan: the coordinator runs `archive-plan.js` itself.
The worker authors the commit message from the staged diff and, on the Direct
Build route, executes the archive order the coordinator validated. It never
commits.

## Flow

**Prompts:** Always loaded: 12.4k; with every on-demand file: 12.4k.

```mermaid
flowchart TD
    R["Creation message: --report-dir + envelope"] --> LC
    subgraph AW["archive/worker.md (12.4k)"]
        LC["§ Lifecycle<br/>strip --report-dir, keep it for every report"]
        LC --> ENV{"§ Invocation<br/>first line?"}
        ENV -->|"--archive-commit-message"| MS["🔗 § Message stretch (/sai-archive commit gate)<br/>read-only: git diff --cached → message under commit-rules<br/>(given body lines, given closing line last, no Closes of its own)"]
        MS --> MD{"Staged diff supports a message?"}
        MD -->|no| F
        ENV -->|"--direct-build-execute"| EX["§ Direct Build (unattended) execute continuation"]
        ENV -->|other| F["failed (altered envelope)"]
        EX --> VO{"Order complete, pending,<br/>drafts only for the 2 no-specs destinations?"}
        VO -->|no| F
        VO -->|yes| PL>"Re-run archive-plan.js plan (read-only)<br/>fingerprint must match"]
        PL --> RUN["Sync specs, move to archive, stage owned paths<br/>(foreign-index-preservation)"]
    end
    MD -->|yes| REP1["completed: summary = the full message, changed_files empty"]
    RUN --> REP2["completed: staged paths"]
```

On the ordinary route the [`/sai-archive`](../commands/sai-archive.md)
coordinator creates the worker at its post-archive commit gate (**§ Create a
new commit**, step 3), only when none is alive, after it staged the plan's paths
and the empty-index guard passed. The worker writes nothing and runs no git
mutation there; the coordinator commits the returned `summary` with
`git commit -F -`. An amend, a `Do nothing`, or a skipped gate creates no worker.

> **Links:** [`/sai-archive`](../commands/sai-archive.md) ·
> [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [safe-operations](../skills/safe-operations.md)

## Load tree

Root: `sai/commands/archive/worker.md`, installed as `sai/commands/archive/worker.md`. Always loaded: 69.2k; with every on-demand file: 116.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 19 nodes, 8 conditional, 1 skills, 0 unresolved, 116.5k chars
sai/commands/archive/worker.md  (12.4k)
  sai/policies/worker-report-transport.md  (12.0k)
    sai/policies/tool-call-notes.md  (2.8k)
    ? sai/policies/stage-machine-steps.md  (3.6k)
      ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/worker-report-author.md  (3.2k)
    ? sai/policies/worker-report-receiver.md  (20.2k)
    ? sai/policies/worker-report-budget.md  (5.4k)
  sai/policies/public-chat.md  (4.4k)
  sai/commands/archive/instructions.md  (2.5k)
    sai/policies/tool-resolution.md  (7.8k)
    sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/policies/stage-machine-documents.md  (4.3k)
    ? sai/policies/tool-results.md  (3.0k)
  sai/commands/archive/retirement-declaration.md  (5.7k)
    sai/policies/command-execution.md  (5.1k)
  [skill] safe-operations
  sai/policies/commit-rules.md  (10.2k)
  sai/policies/foreign-index-preservation.md  (2.6k)
  ? sai/policies/verified-precondition-handback.md  (1.8k)
```

```mermaid
flowchart LR
    N0["commands/archive/worker.md (12.4k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N2["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N8["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N9["commands/archive/instructions.md (2.5k)<br/>archive plan tool"]
        N10["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N11["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N14["commands/archive/retirement-declaration.md (5.7k)<br/>retirement declaration"]
        N15["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N16["🔗 safe-operations skill"]
        N17["policies/commit-rules.md (10.2k)<br/>commit message rules"]
        N18["policies/foreign-index-preservation.md (2.6k)<br/>keep foreign staged entries"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N3["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N4["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N5["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N6["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N7["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N12["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N13["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N19["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
    end
    N0 --> N1
    N1 --> N2
    N1 -.->|"progress report to a step machine"| N3
    N3 --> N4
    N1 -.->|"saving a report as a routed worker"| N5
    N1 -.->|"subagent operation or report receipt"| N6
    N1 -.->|"dispatching a budget agent"| N7
    N0 --> N8
    N0 --> N9
    N9 --> N10
    N9 --> N11
    N11 -.->|"document registration, amendment, or export"| N12
    N9 -.->|"before reading a tool result"| N13
    N0 --> N14
    N14 --> N15
    N0 --> N16
    N0 --> N17
    N0 --> N18
    N0 -.->|"before an improvised hand-back"| N19
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N3,N4,N5,N6,N7,N12,N13,N19 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-archive` (message stretch) | [commands/sai-archive.md](../commands/sai-archive.md) |

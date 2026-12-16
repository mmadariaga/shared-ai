# `sai-archive-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 59.9k; with every on-demand file: 74.9k. |
| Card | `sai/commands/archive/worker.md` (+ `instructions.md`, `retirement-declaration.md`) |
| Binding | `sai/orchestration/workers/bindings/archive-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Step 8 (execute order); [`/sai-archive`](../commands/sai-archive.md) post-archive commit gate (message stretch) |

## Role

Never computes the archive plan: the coordinator runs `archive-plan.js` itself.
The worker authors the commit message from the staged diff and, on the Direct
Build route, executes the archive order the coordinator validated. It never
commits.

## Flow

**Prompts:** Always loaded: 12.1k; with every on-demand file: 12.1k.

```mermaid
flowchart TD
    R["Creation message: --report-dir + envelope"] --> LC
    subgraph AW["archive/worker.md (12.1k)"]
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

Root: `sai/commands/archive/worker.md`, installed as `sai/commands/archive/worker.md`. Always loaded: 59.9k; with every on-demand file: 74.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 15 nodes, 4 conditional, 1 skills, 0 unresolved, 74.7k chars
sai/commands/archive/worker.md  (12.1k)
  sai/policies/subagent-worker.md  (3.0k)
    sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/public-chat.md  (4.4k)
  sai/commands/archive/instructions.md  (2.5k)
    sai/policies/tool-resolution.md  (7.8k)
    sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/policies/stage-machine-documents.md  (4.3k)
        ? sai/policies/stage-machine.md  (5.9k)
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
    N0["commands/archive/worker.md (12.1k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/subagent-worker.md (3.0k)<br/>save a report and end the turn"]
        N2["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["commands/archive/instructions.md (2.5k)<br/>archive plan tool"]
        N5["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N6["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N10["commands/archive/retirement-declaration.md (5.7k)<br/>retirement declaration"]
        N11["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N12["🔗 safe-operations skill"]
        N13["policies/commit-rules.md (10.2k)<br/>commit message rules"]
        N14["policies/foreign-index-preservation.md (2.6k)<br/>keep foreign staged entries"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N8["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N9["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N15["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
    end
    N0 --> N1
    N1 --> N2
    N0 --> N3
    N0 --> N4
    N4 --> N5
    N4 --> N6
    N6 -.->|"document registration, amendment, or export"| N7
    N7 --> N8
    N4 -.->|"before reading a tool result"| N9
    N0 --> N10
    N10 --> N11
    N0 --> N12
    N0 --> N13
    N0 --> N14
    N0 -.->|"before an improvised hand-back"| N15
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N15 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-archive` (message stretch) | [commands/sai-archive.md](../commands/sai-archive.md) |

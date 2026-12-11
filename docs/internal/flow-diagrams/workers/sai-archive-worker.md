# `sai-archive-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Card | `sai/commands/archive/worker.md` (+ `instructions.md`, `retirement-declaration.md`) |
| Binding | `sai/orchestration/workers/bindings/archive-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/explore-direct-build.md) Step 8 and final commit; `/sai-archive` *(not yet diagrammed)* |

## Role

Never computes the archive plan: the coordinator runs `archive-plan.js` itself.
The worker authors the commit message from the staged diff and, on the Direct
Build route, executes the archive order the coordinator validated. It never
commits.

## Flow

```mermaid
flowchart TD
    R["ready"] --> ENV
    subgraph AW["archive/worker.md"]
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

```text
sai/commands/archive/worker.md  (12.6k)
  sai/policies/verified-precondition-handback.md  (1.8k)
  sai/policies/worker-report-transport.md  (12.1k)
  sai/policies/public-chat.md  (7.1k)
  sai/commands/archive/instructions.md  (3.6k)
    sai/policies/tool-resolution.md  (7.7k)
    sai/policies/issue-origin-preservation.md  (3.7k)
  sai/commands/archive/retirement-declaration.md  (5.7k)
    sai/policies/command-execution.md  (5.1k)
  [skill] safe-operations
  sai/policies/commit-rules.md  (10.2k)
  sai/policies/foreign-index-preservation.md  (2.6k)
```

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-archive` coordinator | *(not yet diagrammed)* |

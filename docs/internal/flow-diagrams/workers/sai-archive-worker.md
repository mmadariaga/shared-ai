# `sai-archive-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 1.5k; with every on-demand file: 27.3k. |
| Card | `sai/commands/archive/worker.md` (router) + `steps/commit-message.md` or `steps/direct-build-execute.md`, one per marker |
| Binding | `sai/orchestration/workers/bindings/archive-worker.md` |
| Dispatched by | [Direct Build coordinator](../coordinators/direct-build-run.md) Step 8 (execute order) and Final commit (message); [`/sai-archive`](../commands/sai-archive.md) post-archive commit gate (message stretch); [`/sai-build`](../commands/sai-build.md) archive step (message, `build/archive.md`) |

## Role

Never computes the archive plan for a coordinator: the coordinator runs
`archive-plan.js` itself. The worker routes by the marker line and loads only
that route's step: it authors the commit message from the staged diff, or, on
the Direct Build route, executes the archive order the coordinator validated.
It never asks, never commits, and never pushes.

## Flow

**Prompts:** Always loaded: 1.5k; with every on-demand file: 10.3k.

```mermaid
flowchart TD
    R["Creation message: --report-dir + --report-file + chat-language lines + envelope"] --> MSG
    subgraph AW["archive/worker.md (1.5k)"]
        MSG["§ Messages<br/>strip the chat-language lines, keep the value"]
        MSG --> ENV{"first remaining line?"}
        ENV -->|other| F["failed (altered envelope)"]
    end
    ENV -->|"--archive-commit-message"| MS
    ENV -->|"--direct-build-execute"| VO
    subgraph CMF["archive/steps/commit-message.md (1.2k)"]
        MS["read-only: git diff --cached → message under commit-rules<br/>(given body lines, given closing line last, no Closes of its own)"]
        MS --> MD{"Staged diff supports a message?"}
    end
    MD -->|no| F
    MD -->|yes| REP1["completed: summary = the full English message, no prefix, changed_files empty"]
    subgraph DBE["archive/steps/direct-build-execute.md (7.7k)"]
        VO{"§ Validation<br/>order complete, pending, drafts only for the 2 no-specs destinations?"}
        VO -->|yes| PL>"archive-plan.js plan --output &lt;report dir&gt;/archive-plan.json<br/>(read-only) fingerprint must match"]
        PL --> RUN>"§ Execution: draft materialization · 0. declare · 1. CLI archive + origin<br/>2. foreign entries aside (foreign-index-preservation) + archive-plan.js stage · 3. no commit, restore"]
    end
    VO -->|no| F
    PL -->|"refusal or other fingerprint"| F
    RUN --> REP2["completed: realized paths, summary in the chat language"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style CMF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style DBE stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

On the ordinary route the [`/sai-archive`](../commands/sai-archive.md)
coordinator creates the worker at its post-archive commit gate (**§ Create a
new commit**, step 2), only when none is alive, after `archive-plan.js stage`
staged the plan's paths and found the index not empty. The worker writes
nothing and runs no git mutation there; the coordinator commits the returned
`summary` with `git commit -F -`. An amend, a `Do nothing`, or a skipped gate
creates no worker. The message `summary` is a persistent artifact: English,
whatever the chat-language line said. The Direct Build execute order writes its
summary in the chat language; its declaration and origin check run through
`archive-plan.js declare` and `origin`.

> **Links:** [`/sai-archive`](../commands/sai-archive.md) ·
> [Direct Build coordinator](../coordinators/direct-build-run.md) ·
> [safe-operations](../skills/safe-operations.md)

## Load tree

Root: `sai/commands/archive/worker.md`, installed as `sai/commands/archive/worker.md`. Always loaded: 1.5k; with every on-demand file: 27.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 6 nodes, 6 conditional, 1 skills, 0 unresolved, 27.3k chars
sai/commands/archive/worker.md  (1.5k)
  ? sai/commands/archive/steps/commit-message.md  (1.2k)
    ? sai/policies/commit-rules.md  (9.9k)
  ? sai/commands/archive/steps/direct-build-execute.md  (7.7k)
    ? sai/policies/command-execution.md  (4.1k)
    ? [skill] safe-operations
    ? sai/policies/foreign-index-preservation.md  (2.9k)
```

```mermaid
flowchart LR
    N0["commands/archive/worker.md (1.5k)"]
    subgraph ONDEMAND["On demand (Fetch?)"]
        N1["commands/archive/steps/commit-message.md (1.2k)<br/>archive commit message"]
        N2["policies/commit-rules.md (9.9k)<br/>commit message rules"]
        N3["commands/archive/steps/direct-build-execute.md (7.7k)<br/>Direct Build archive order"]
        N4["policies/command-execution.md (4.1k)<br/>command mutation points"]
        N5["🔗 safe-operations skill"]
        N6["policies/foreign-index-preservation.md (2.9k)<br/>keep foreign staged entries"]
    end
    N0 -.->|"--archive-commit-message"| N1
    N1 --> N2
    N0 -.->|"--direct-build-execute"| N3
    N3 --> N4
    N3 --> N5
    N3 --> N6
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N1,N2,N3,N4,N5,N6 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-archive` (message stretch) | [commands/sai-archive.md](../commands/sai-archive.md) |

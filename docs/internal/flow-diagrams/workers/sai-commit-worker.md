# `sai-commit-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 49.6k; with every on-demand file: 94.5k. |
| Card | `sai/commands/commit/worker.md` → `sai/commands/commit/instructions.md` |
| Binding | `sai/orchestration/workers/bindings/commit-worker.md` |
| Dispatched by | [`/sai-commit`](../commands/sai-commit.md) (Start step 3) |

## Role

The commit message author of one `/sai-commit` invocation. It reads the staged
state with `commit.js collect`, drafts a Conventional Commits message faithful to
`git diff --cached`, and asks every question (pushed amend, sensitive files,
authorization) as a `needs_input` report. It runs read-only git only, writes no
repository file, and never commits.

## Flow

**Prompts:** Always loaded: 18.2k; with every on-demand file: 18.2k.

```mermaid
flowchart TD
    R["§ Lifetime<br/>first dispatch: event: ready"] --> T["Task: strip --report-dir, arguments_value"]
    T --> S1
    subgraph IN["commit/instructions.md (5.1k) › § Workflow"]
        S1>"§ Step 1: Collect Staged State<br/>commit.js collect --json [--amend]"]
        S1 -->|"nothing staged, not amending"| STOP["No staged changes. Use git add first. (stop)"]
        S1 -->|"amend_target.already_pushed"| QA(["needs_input: Amend the already-pushed commit anyway?<br/>no (Recommended) / yes"])
        S1 -->|"sensitive_files"| QS(["needs_input: Commit these sensitive-looking files?<br/>no (Recommended) / yes"])
        QA & QS -->|yes| S2
        S1 --> S2["§ Step 2: Classify the Change → § Step 3: Determine Scope<br/>→ § Step 4: Compose the Message → § Step 5: Verify Faithfulness<br/>commit-rules.md (10.2k), detected_style adoption or fallback"]
        S2 --> S6(["§ Step 6: Present and Authorize<br/>summary: inventory + Totals + message<br/>Run git commit on the staged changes above?<br/>yes (Recommended) / no / Allow on this session"])
        S6 -->|"yes or Allow on this session"| DONE["completed: exact message, amend flag,<br/>confirmed sensitive list, attribution request"]
        S6 -->|no| DECL["completed: message ready to copy, nothing committed"]
    end
    STOP & DONE & DECL --> PUT
    subgraph WK["commit/worker.md (2.9k)"]
        PUT>"§ Result<br/>transfer.js put --exclusive → {path, sha256} + warming"]
    end
```

Every question ends the stretch: the coordinator forwards the answer in the next
message to the same worker. Steps 1–5 of `instructions.md` are stable so that
other commands can reuse them; the [`/sai-archive`](../commands/sai-archive.md)
commit gate cites Step 1's sensitive-file heuristic. **§ Git:** read-only git,
`commit.js collect`, and `transfer.js put` only; no `git add`, `git commit`,
`commit.js apply`, or subagent.

> **Links:** [`/sai-commit`](../commands/sai-commit.md) ·
> [`/sai-archive`](../commands/sai-archive.md)

## Load tree

Root: `sai/commands/commit/worker.md`, installed as `sai/commands/commit/worker.md`. Always loaded: 49.6k; with every on-demand file: 94.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 13 nodes, 5 conditional, 0 skills, 0 unresolved, 94.6k chars
sai/commands/commit/worker.md  (2.9k)
  sai/policies/verified-precondition-handback.md  (1.8k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/worker-report-transport.md  (12.1k)
    ? sai/policies/stage-machine-steps.md  (5.6k)
      ? sai/policies/stage-machine.md  (12.5k)
    ? sai/policies/worker-report-author.md  (2.6k)
    ? sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/policies/worker-report-budget.md  (5.3k)
  sai/commands/commit/instructions.md  (5.1k)
    sai/policies/commit-rules.md  (10.2k)
```

```mermaid
flowchart LR
    N0["commands/commit/worker.md (2.9k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N2["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N3["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N5["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N11["commands/commit/instructions.md (5.1k)<br/>commit message steps"]
        N12["policies/commit-rules.md (10.2k)<br/>commit message rules"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N7["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N8["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N9["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N10["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
    end
    N0 --> N1
    N0 --> N2
    N0 --> N3
    N3 --> N4
    N0 --> N5
    N5 -.->|"progress report to a step machine"| N6
    N6 --> N7
    N5 -.->|"saving a report as a routed worker"| N8
    N5 -.->|"subagent operation or report receipt"| N9
    N5 -.->|"dispatching a budget agent"| N10
    N0 --> N11
    N11 --> N12
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N7,N8,N9,N10 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Links

| Node | Page |
|---|---|
| `/sai-commit` (the coordinator) | [commands/sai-commit.md](../commands/sai-commit.md) |
| `/sai-archive` (commit gate) | [commands/sai-archive.md](../commands/sai-archive.md) |

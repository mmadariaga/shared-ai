# `sai-merge-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 8.7k; with every on-demand file: 42.5k. |
| Card | `sai/commands/merge/worker.md` |
| Binding | `sai/orchestration/workers/bindings/merge-worker.md` |
| Dispatched by | [`/sai-merge`](../commands/sai-merge.md): one integrator per run, and one fresh reviewer |

## Role

The merge worker of one `/sai-merge` run. In integrator mode it takes the
launched operation to a finalized commit: it resolves each conflict by commit
intent, writes the result, repairs ADR/DDR collisions, runs the selected tests,
and commits. In reviewer mode it is a fresh instance that reads the final tree
and writes nothing. It asks the user nothing and dispatches no subagent; the
coordinator carries its escalations to the user.

## Flow

**Prompts:** Always loaded: 8.7k; with every on-demand file: 8.7k.

```mermaid
flowchart TD
    MODE{"merge/worker.md (8.7k): the message names the mode"}
    MODE -->|integrator| INT["Integration: resolve by commit intent, preserve deletions"]
    MODE -->|reviewer| REV["Review: read the final tree vs the source,<br/>report findings, write nothing"]
    INT --> ESC{"Commit intent undecidable?"}
    ESC -->|yes| ESCR["Report escalations, write nothing for those conflicts"]
    ESC -->|no| STG["Stage and continue rebase through all stops"]
    STG --> COL["Check archives and repair collisions even after clean launch"]
    COL --> NEXT{"Next message"}
    NEXT -->|verify| VER["Selected tests; full suite only for production or build conflicts"]
    NEXT -->|"findings"| FIX["Correct each listed defect once, stage"]
    NEXT -->|"failing tests"| TF["Correct each listed failing test once, rerun"]
    NEXT -->|"finalize"| FIN["Merge commit, or the rebase's correction commit; report HEAD"]
    REV --> RP["Report findings, each {identifier, location, issue}"]
```

The worker loads `merge.js` by its path in path mode and reads the coordinator's
run directory before anything else. Code authorship loads `code-quality-priority-stack.md` first. Verification follows
`test-execution.md`, loaded `Fetch?` before the first test run. A merge with no
conflict and no correction runs no test.

**§ Boundaries:** read-only git commands, plus the mutating ones the invocation
authorizes (staging, checkouts of a whole side, `git mv` for a repair, the
commits, and `GIT_EDITOR=true git rebase --continue`); never push, amend, force,
abort, or change config; no subagent. A blocker it cannot resolve is a `failed`
report naming it and the path.

> **Links:** [`/sai-merge`](../commands/sai-merge.md)

## Load tree

Root: `sai/commands/merge/worker.md`, installed as `sai/commands/merge/worker.md`. Always loaded: 8.7k; with every on-demand file: 42.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 7 nodes, 6 conditional, 0 skills, 0 unresolved, 42.4k chars
sai/commands/merge/worker.md  (8.7k)
  ? sai/policies/code-quality-priority-stack.md  (1.7k)
  ? sai/policies/test-execution.md  (16.8k)
    ? sai/policies/tool-resolution.md  (7.8k)
      ? sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/tool-source.md  (1.6k)
    ? sai/policies/tool-results.md  (3.2k)
```

```mermaid
flowchart LR
    N0["commands/merge/worker.md (8.7k)"]
    subgraph ONDEMAND["On demand (Fetch?)"]
        N1["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N2["policies/test-execution.md (16.8k)<br/>choose, run, classify tests"]
        N3["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N5["policies/tool-source.md (1.6k)"]
        N6["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
    end
    N0 -.->|"on demand"| N1
    N0 -.->|"on demand"| N2
    N2 --> N3
    N3 --> N4
    N3 --> N5
    N2 -.->|"before reading a tool result"| N6
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N1,N2,N3,N4,N5,N6 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Links

| Node | Page |
|---|---|
| `/sai-merge` (the coordinator) | [commands/sai-merge.md](../commands/sai-merge.md) |

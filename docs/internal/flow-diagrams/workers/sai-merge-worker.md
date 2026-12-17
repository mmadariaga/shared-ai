# `sai-merge-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 2.6k; with every on-demand file: 2.6k. |
| Card | `sai/commands/merge/worker.md` (+ the step file each `Active step` pointer names, under `sai/commands/merge/steps/`) |
| Binding | `sai/orchestration/workers/bindings/merge-worker.md` |
| Dispatched by | [`/sai-merge`](../commands/sai-merge.md): conflict stop steps 3–4 and review fix rounds, Final steps 1–2 |

## Role

The judge of one `/sai-merge` run: it serves every conflict stop of a rebase
and every final-tree and test correction, and its history is its memory across
them. It decides by commit intent and writes only resolution text through
`merge.js write`, which places the bytes and records the resolution payload;
every git mutation, test run, staging, review, and the ADR/DDR renumbering
belongs to the coordinator and the tool. It asks the user nothing and
dispatches no subagent.

## Flow

**Prompts:** Always loaded: 18.5k; with every on-demand file: 20.2k.

```mermaid
flowchart TD
    R["§ Lifetime<br/>a replacement reads its hand-over first"] --> MSG
    subgraph WK["merge/worker.md (2.6k)"]
        MSG["§ Messages<br/>strip the Chat language lines · summary in that language"]
        MSG --> PT{"Active step: &lt;id&gt; — follow &lt;path&gt;?"}
        PT -->|"no pointer"| FIXR["Fix round or answer: the active step stays"]
        PT -->|"pointer: fetch the step file once per session"| STEP
    end
    subgraph SP["merge/steps/"]
        STEP{"Active step"}
        STEP -->|resolve| RS["steps/resolve.md (7.9k)<br/>§ Decide by commit intent"]
        STEP -->|reuse| RU["steps/reuse.md (1.5k)<br/>apply the recipe, no new recipe"]
        STEP -->|final-correction| FC["steps/final-correction.md (2.0k)<br/>propose ranges for the findings"]
        STEP -->|test-correction| TC["steps/test-correction.md (1.9k)<br/>propose ranges from the failure record"]
        RS --> ES{"Escalation?"}
        ES -->|yes| SR["escalation report: decisions + escalations, nothing written"]
        ES -->|no| WR>"merge.js write --record --input-file payload --resolution record<br/>(or a correction snapshot, no --resolution)"]
        WR --> RR["Result: decisions, resolution {path, sha256}, optional recipe"]
        RU --> WR
    end
    FIXR --> STEP
    RS & RU & FC & TC -.- CM["steps/common.md (2.6k)<br/>Sides · Provenance · Commit intent · Conflict bundle"]
    RS & TC -.->|"authoring code"| CQ["code-quality-priority-stack.md (1.7k)"]
    SR & RR & FC & TC --> PUT>"subagent-reports.js put --exclusive --command merge<br/>(validates first) into the named file → closing line"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CQ lazy
```

The step files are not in this worker's Load tree: the coordinator's pointer
line names them, and the worker fetches each one once per session. Every step
fetches `steps/common.md`, and `reuse` fetches `steps/resolve.md`. `resolve`
and `test-correction` load `code-quality-priority-stack.md` (`Fetch?`) only
before authoring code. A correction snapshot authorizes byte ranges only; a
correction has no resolution record and no `decisions`. `merge.js` is resolved
with the fetch tool in path mode; the worker loads no `remember.md` or
`tool-resolution.md`.

**§ Boundaries:** read-only git commands only, no rename, no staging, no test
run (it reads the coordinator's failure record), no subagent; every path
`merge.js write` placed goes into `changed_files`. A blocker it cannot report
in the step's schema is a `failed` report naming it and the path.

> **Links:** [`/sai-merge`](../commands/sai-merge.md)

## Load tree

Root: `sai/commands/merge/worker.md`, installed as `sai/commands/merge/worker.md`. Always loaded: 2.6k; with every on-demand file: 2.6k.

Raw `fetch.js` output:

```text
sai/commands/merge/worker.md  (2.6k)
```

```mermaid
flowchart LR
    N0["commands/merge/worker.md (2.6k)"]
```

## Links

| Node | Page |
|---|---|
| `/sai-merge` (the coordinator) | [commands/sai-merge.md](../commands/sai-merge.md) |

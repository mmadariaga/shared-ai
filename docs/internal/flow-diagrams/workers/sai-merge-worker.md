# `sai-merge-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 19.7k; with every on-demand file: 19.7k. |
| Card | `sai/commands/merge/worker.md` (+ the step file each `Active step` pointer names, under `sai/commands/merge/steps/`) |
| Binding | `sai/orchestration/workers/bindings/merge-worker.md` |
| Dispatched by | [`/sai-merge`](../commands/sai-merge.md): conflict stop steps 3–4 and review fix rounds, Final steps 1–3 |

## Role

The judge of one `/sai-merge` run: it serves every conflict stop of a rebase,
every final-tree and test correction, and the ADR/DDR renumbering plan, and its
history is its memory across them. It decides by commit intent and writes only
resolution text through `merge.js write`, which places the bytes; every git
mutation, test run, staging, and review belongs to the coordinator. It asks the
user nothing and dispatches no subagent.

## Flow

**Prompts:** Always loaded: 27.1k; with every on-demand file: 28.7k.

```mermaid
flowchart TD
    R["§ Lifetime<br/>first task in the creation message"] --> MSG
    subgraph WK["merge/worker.md (3.3k)"]
        MSG["§ Messages<br/>creation message: strip --report-dir · a replacement reads its hand-over first"]
        MSG --> PT{"Active step: &lt;id&gt; — follow &lt;path&gt;?"}
        PT -->|"no pointer"| FIXR["Fix round or answer: the active step stays"]
        PT -->|"pointer: fetch the step file once per session"| STEP
    end
    subgraph SP["merge/steps/"]
        STEP{"Active step"}
        STEP -->|resolve| RS["steps/resolve.md (7.2k)<br/>+ steps/strategy.md (2.8k)"]
        STEP -->|reuse| RU["steps/reuse.md (1.4k)<br/>apply the recipe, no new recipe"]
        STEP -->|final-correction| FC["steps/final-correction.md (2.3k)<br/>propose ranges for the findings"]
        STEP -->|test-correction| TC["steps/test-correction.md (2.1k)<br/>propose ranges from the failure record"]
        STEP -->|renumbering-plan| RP["steps/renumbering-plan.md (4.7k)<br/>repair-required plan: old_h1 → new_h1, references"]
        RS --> ES{"Escalation?"}
        ES -->|yes| SR["strategy report: decisions + escalations, nothing written"]
        ES -->|no| WR>"merge.js write --record --input payload<br/>(authored regions or a correction snapshot)"]
        WR --> RR["Result: decisions, payload, optional recipe"]
        RU --> WR
    end
    FIXR --> STEP
    RS & RU & FC & TC & RP -.- CM["steps/common.md (3.3k)<br/>Sides · Provenance · Commit intent · Conflict bundle · Reports"]
    RS & TC -.->|"authoring code"| CQ["code-quality-priority-stack.md (1.7k)"]
    SR & RR & FC & TC & RP --> PUT>"§ Reports<br/>subagent-reports.js put --exclusive --command merge<br/>(validates first) into the named file → closing line"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CQ lazy
```

The step files are not in this worker's Load tree: the coordinator's pointer
line names them, and the worker fetches each one once per session. Every step
fetches `steps/common.md`; `resolve` also fetches `steps/strategy.md`, and
`reuse` fetches `steps/resolve.md`. `resolve` and `test-correction` load
`code-quality-priority-stack.md` (`Fetch?`) only before authoring code. A
correction snapshot authorizes byte ranges only; a correction has no payload and
no `decisions`.

**§ Boundaries:** read-only git commands only, no rename, no staging, no test
run (it reads the coordinator's failure record), no subagent; every path
`merge.js write` placed goes into `changed_files`. A blocker it cannot report
in the step's schema is a `failed` report naming it and the path.

> **Links:** [`/sai-merge`](../commands/sai-merge.md)

## Load tree

Root: `sai/commands/merge/worker.md`, installed as `sai/commands/merge/worker.md`. Always loaded: 19.7k; with every on-demand file: 19.7k.

Raw `fetch.js` output:

```text
graph: 1 entries, 5 nodes, 0 conditional, 1 skills, 0 unresolved, 19.6k chars
sai/commands/merge/worker.md  (3.3k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  sai/policies/tool-resolution.md  (7.8k)
    sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/subagent-worker.md  (3.0k)
```

```mermaid
flowchart LR
    N0["commands/merge/worker.md (3.3k)"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/remember.md (2.8k)<br/>standing session rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N5["policies/subagent-worker.md (3.0k)<br/>save a report and end the turn"]
    end
    N0 --> N1
    N1 --> N2
    N0 --> N3
    N3 --> N4
    N0 --> N5
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| `/sai-merge` (the coordinator) | [commands/sai-merge.md](../commands/sai-merge.md) |

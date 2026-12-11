# `budget-explorer`

| | |
|---|---|
| Kind | Budget subagent (read-only research) |
| Size | Always loaded: 47.8k; with every on-demand file: 95.7k. |
| Agent file | `agents/{harness}/budget-explorer.md` → `sai/policies/explore-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-explorer/SKILL.md`, loaded through [budget](../skills/budget.md) or `budget-ro` |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Cheap, bounded, read-only lookup. It returns a summary under the caller's output
contract and saves its full answer to the report directory; synthesis stays with
the caller. Each execution segment has a ceiling of 40 tool calls.

## Dispatcher side (binding skill)

**Prompts:** Always loaded: 55.9k; with every on-demand file: 55.9k.

```mermaid
flowchart TD
    subgraph BS["budget-explorer SKILL.md (4.7k)"]
        RQ["§ Opencode routing<br/>route query: claude or opencode"] --> CR["§ Subagent binding<br/>Agent(budget-explorer, background)"]
        CR --> SPN["§ Spawn prompt<br/>--report-dir + goal + output contract"]
        SPN --> WD["§ Warming and dispose<br/>one live explorer per run; continuations reuse it;<br/>parallel searches start more"]
    end
```

`/sai-explore` adds a **two-phase startup** (`steps/explorer-dispatch.md`): the
creation carries only a ready prompt; goal and contract go in the continuation.

## Agent side

**Prompts:** Always loaded: 47.3k; with every on-demand file: 95.2k.

```mermaid
flowchart TD
    subgraph EA["policies/explore-agent.md (11.2k)"]
        G["Goal + output contract"] --> TA["§ Tool-preference ladder<br/>tool-access.md (4.2k): granted tools only"]
        TA --> L1{"1. Codegraph<br/>1a MCP · 1b CLI"}
        L1 -->|"not available / no answer"| L2{"2. git grep"}
        L2 -->|"not available / no answer"| L3["3. Glob, Grep, direct reads"]
        L1 & L2 & L3 --> DL["§ Ladder level discard logging<br/>ladder_discards"]
        DL --> SC["§ Filesystem research scope<br/>out_of_root_requests"]
        SC --> OC["§ Output contract"]
        OC --> SR["§ Saved report<br/>transfer.js put → {path, sha256}"]
    end
```

Also in force: **§ Decision-record index** (current vs. historical ADR/DDR),
**§ Per-segment tool-call ceiling**, **§ Docs-vs-code drift check**.

## Callers

[`/sai-explore`](../commands/sai-explore.md) (all discovery), the
[plan segment cycle](../coordinators/plan-cycle.md) (research hand-over),
[`sai-1-spec-proposal-worker`](sai-1-spec-proposal-worker.md),
[`sai-2-design-worker`](sai-2-design-worker.md),
[`sai-backfill-worker`](sai-backfill-worker.md),
[`sai-4-review-worker`](sai-4-review-worker.md) (review mode, ≤ 8 dispatches),
the audit workers [`sai-5-security-worker`](sai-5-security-worker.md),
[`sai-6-performance-worker`](sai-6-performance-worker.md),
[`sai-7-accessibility-worker`](sai-7-accessibility-worker.md) (≤ 8 each),
the [implement segment](../coordinators/implement-segment.md) (live explorer).

## Load tree

Root: `agents/claude/budget-explorer.md`, installed as `agents/budget-explorer.md`. Always loaded: 47.8k; with every on-demand file: 95.7k.

Raw `fetch.js` output:

```text
agents/budget-explorer.md  (0.5k)
  [skill] fetch
  sai/policies/explore-agent.md  (11.2k)
    sai/policies/worker-lifecycle.md  (17.1k)
    sai/policies/worker-report-transport.md  (12.1k)
      sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.5k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.3k)
    sai/policies/tool-access.md  (4.2k)
    ? sai/policies/tool-results.md  (3.0k)
```

```mermaid
flowchart LR
    N0["agents/budget-explorer.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/explore-agent.md (11.2k)<br/>explorer contract"]
        N3["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N4["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N11["policies/tool-access.md (4.2k)<br/>capability profile check"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N7["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N8["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N9["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N10["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N12["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N4 -.->|"progress report to a step machine"| N6
    N6 --> N7
    N4 -.->|"saving a report as a routed worker"| N8
    N4 -.->|"subagent operation or report receipt"| N9
    N4 -.->|"dispatching a budget agent"| N10
    N2 --> N11
    N2 -.->|"before reading a tool result"| N12
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N7,N8,N9,N10,N12 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |
| Callers | see § Callers |

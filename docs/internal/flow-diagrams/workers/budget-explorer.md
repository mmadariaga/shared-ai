# `budget-explorer`

| | |
|---|---|
| Kind | Budget subagent (read-only research) |
| Size | Always loaded: 11.8k; with every on-demand file: 14.8k. |
| Agent file | `agents/{harness}/budget-explorer.md` → `sai/policies/explore-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-explorer/SKILL.md`, loaded through [budget](../skills/budget.md) or `budget-ro` |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Cheap, bounded, read-only lookup. It returns a summary under the caller's output
contract and saves its full answer to the report directory; synthesis stays with
the caller. Each execution segment has a ceiling of 40 tool calls.

## Dispatcher side (binding skill)

**Prompts:** Always loaded: 13.2k; with every on-demand file: 13.2k.

```mermaid
flowchart TD
    subgraph BS["budget-explorer SKILL.md (4.7k)"]
        RQ["§ Opencode routing<br/>open --agent answers claude or opencode<br/>(a handed directory: route --agent)"] --> CR["§ Subagent binding<br/>Agent(budget-explorer, background)"]
        CR --> SPN["§ Spawn prompt<br/>goal + output contract; envelope per<br/>subagent-coordinator.md (8.5k) § Budget helpers"]
        SPN --> WD["§ Warming and dispose<br/>a disposing dispatcher reads § The switch only;<br/>one live explorer per run; continuations reuse it"]
    end
```

`/sai-explore` creates its explorers like any other dispatcher: the goal and
the output contract travel in the creation message, with no handshake.

## Agent side

**Prompts:** Always loaded: 8.2k; with every on-demand file: 8.2k.

```mermaid
flowchart TD
    subgraph EA["policies/explore-agent.md (8.2k)"]
        G["Goal + output contract"] --> TA["§ Tool-preference ladder"]
        TA --> L1{"1. Codegraph<br/>1a MCP · 1b CLI"}
        L1 -->|"not available / no answer"| L2{"2. git grep"}
        L2 -->|"not available / no answer"| L3["3. Glob, Grep, direct reads"]
        L1 & L2 & L3 --> DL["§ Ladder level discard logging<br/>ladder_discards"]
        DL --> SC["§ Filesystem research scope<br/>out_of_root_requests"]
        SC --> OC["§ Output contract"]
        OC --> SR["§ Saved report<br/>subagent-reports.js put into the named file → closing line"]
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

Root: `agents/claude/budget-explorer.md`, installed as `agents/budget-explorer.md`. Always loaded: 11.8k; with every on-demand file: 14.8k.

Raw `fetch.js` output:

```text
agents/budget-explorer.md  (0.5k)
  [skill] fetch
  sai/policies/explore-agent.md  (8.2k)
    sai/policies/subagent-worker.md  (3.1k)
    ? sai/policies/tool-results.md  (3.0k)
```

```mermaid
flowchart LR
    N0["agents/budget-explorer.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/explore-agent.md (8.2k)<br/>explorer contract"]
        N3["policies/subagent-worker.md (3.1k)<br/>save a report and end the turn"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N4["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 -.->|"before reading a tool result"| N4
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N4 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |
| Callers | see § Callers |

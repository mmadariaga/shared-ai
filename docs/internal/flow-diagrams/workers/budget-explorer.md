# `budget-explorer`

| | |
|---|---|
| Kind | Budget subagent (read-only research) |
| Size | Always loaded: 14.5k; with every on-demand file: 14.5k. |
| Agent file | `agents/{harness}/budget-explorer.md` → `sai/policies/explore-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-explorer/SKILL.md`, loaded through [budget](../skills/budget.md) or `budget-ro` |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Cheap, bounded, read-only lookup. It returns a summary under the caller's output
contract and saves its full answer to the report directory; synthesis stays with
the caller. Each execution segment has a ceiling of 40 tool calls.

## Dispatcher side (binding skill)

**Prompts:** Always loaded: 14.4k; with every on-demand file: 14.4k.

```mermaid
flowchart TD
    subgraph BS["budget-explorer SKILL.md (4.1k)"]
        RQ["§ Opencode routing<br/>open --agent answers claude or opencode<br/>(a handed directory: route --agent)"] --> CR["§ Subagent binding<br/>Agent(budget-explorer, background)"]
        CR --> SPN["§ Spawn prompt<br/>goal + output contract; envelope per<br/>subagent-coordinator.md (10.3k) § Budget helpers"]
        SPN --> WD["§ Warming and dispose<br/>a disposing dispatcher reads § The switch only;<br/>sequential searches reuse the live explorer (§ Budget helpers);<br/>parallel ones start more"]
    end
```

`/sai-explore` creates its explorers like any other dispatcher: the goal and
the output contract travel in the creation message, with no handshake.

## Agent side

**Prompts:** Always loaded: 11.6k; with every on-demand file: 11.6k.

```mermaid
flowchart TD
    subgraph EA["policies/explore-agent.md (7.4k)"]
        G["Goal + output contract"] --> TA["§ Tool-preference ladder"]
        TA --> L1{"1. Codegraph<br/>1a MCP · 1b CLI"}
        L1 -->|"not available / no answer"| L2{"2. git grep"}
        L2 -->|"not available / no answer"| L3["3. Glob, Grep, direct reads"]
        L1 & L2 & L3 --> DL["§ Ladder level discard logging<br/>ladder_discards"]
        DL --> SC["§ Filesystem research scope<br/>out_of_root_requests"]
        SC --> OC["§ Output contract<br/>saved under subagent-worker.md (4.2k) § Save and close → closing line"]
    end
```

Also in force: **§ Decision-record index** (current vs. historical ADR/DDR),
**§ Per-segment tool-call ceiling**, **§ Docs-vs-code drift check**.

The agent file opens with the bootstrap: it loads the `fetch` skill alone (on
opencode it also checks the `opencode` identity), runs its `fetch.js`, and reads
the paths it prints. When any of these fails, the agent reports the error and
stops before this flow.

> **Links:** [fetch](../skills/fetch.md)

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

Root: `agents/claude/budget-explorer.md`, installed as `agents/budget-explorer.md`. Always loaded: 14.5k; with every on-demand file: 14.5k.

Raw `fetch.js` output:

```text
agents/budget-explorer.md  (1.3k)
  [skill] fetch
  sai/policies/explore-agent.md  (7.4k)
    sai/policies/subagent-worker.md  (4.2k)
      sai/policies/tool-source.md  (1.6k)
```

```mermaid
flowchart LR
    N0["agents/budget-explorer.md (1.3k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/explore-agent.md (7.4k)<br/>explorer contract"]
        N3["policies/subagent-worker.md (4.2k)<br/>save a report and end the turn"]
        N4["policies/tool-source.md (1.6k)"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N3 --> N4
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |
| Callers | see § Callers |

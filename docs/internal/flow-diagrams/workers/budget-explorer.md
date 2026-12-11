# `budget-explorer`

| | |
|---|---|
| Kind | Budget subagent (read-only research) |
| Agent file | `agents/{harness}/budget-explorer.md` → `sai/policies/explore-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-explorer/SKILL.md`, loaded through [budget](../skills/budget.md) or `budget-ro` |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Cheap, bounded, read-only lookup. It returns a summary under the caller's output
contract and saves its full answer to the report directory; synthesis stays with
the caller. Each execution segment has a ceiling of 40 tool calls.

## Dispatcher side (binding skill)

```mermaid
flowchart TD
    subgraph BS["budget-explorer SKILL.md"]
        RQ["§ Opencode routing<br/>route query: claude or opencode"] --> CR["§ Subagent binding<br/>Agent(budget-explorer, background)"]
        CR --> SPN["§ Spawn prompt<br/>--report-dir + goal + output contract"]
        SPN --> WD["§ Warming and dispose<br/>one live explorer per run; continuations reuse it;<br/>parallel searches start more"]
    end
```

`/sai-explore` adds a **two-phase startup** (`steps/explorer-dispatch.md`): the
creation carries only a ready prompt; goal and contract go in the continuation.

## Agent side

```mermaid
flowchart TD
    subgraph EA["policies/explore-agent.md"]
        G["Goal + output contract"] --> TA["§ Tool-preference ladder<br/>tool-access.md: granted tools only"]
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
[`sai-backfill-worker`](sai-backfill-worker.md).

## Load tree

```text
sai/policies/explore-agent.md  (11.2k)
  sai/policies/worker-lifecycle.md  (17.1k)
  sai/policies/worker-report-transport.md  (12.1k)
    sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/worker-report-budget.md  (5.3k)
  sai/policies/tool-access.md  (4.2k)
  ? sai/policies/tool-results.md  (3.0k)
```

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |
| Callers | see § Callers |

# `budget-executor`

| | |
|---|---|
| Kind | Budget subagent (execute-only) |
| Size | Always loaded: 10.0k; with every on-demand file: 10.0k. |
| Agent file | `agents/{harness}/budget-executor.md` → `sai/policies/executor-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-executor/SKILL.md`, loaded through [budget](../skills/budget.md) or directly |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Runs the commands it is given (tests, builds, checks, git) and returns a
low-output report. It never fixes or retries, and it never arms a warming chain.

## Flow

**Prompts:** Always loaded: 5.9k; with every on-demand file: 5.9k.

```mermaid
flowchart TD
    subgraph BS["budget-executor SKILL.md (3.1k)"]
        SP["§ Spawn prompt<br/>--report-dir + exact commands (or a goal)"]
    end
    SP --> CH
    subgraph EX["policies/executor-agent.md (2.8k)"]
        CH{"§ Choosing the command<br/>exact command given?"}
        CH -->|yes| RUN["Run verbatim<br/>(independent commands in parallel)"]
        CH -->|"goal only"| NAR["Narrowest low-output command"] --> RUN
        RUN --> T{"Within the shell timeout?"}
        T -->|yes| FG["Foreground"]
        T -->|no| BG["Background + log + harness wait"]
        FG & BG --> F{"§ Failure"}
        F -->|"failed"| LEAVE["Leave it: no retry, dependents skipped"]
        F --> REP["§ Report<br/>Succeeded / Failed / Skipped per command<br/>+ test tallies, saved into the named file"]
        LEAVE --> REP
    end
```

The agent file opens with the bootstrap: it loads the `fetch` skill alone (on
opencode it also checks the `opencode` identity), runs its `fetch.js`, and reads
the paths it prints. When any of these fails, the agent reports the error and
stops before this flow.

> **Links:** [fetch](../skills/fetch.md)

## Callers

[`/sai-explore`](../commands/sai-explore.md) (`investigation-batch.md`, before
crystallization), the [implement segment](../coordinators/implement-segment.md)
(step tests and selection), and the cards that load the [budget](../skills/budget.md)
skill: the [spec segment](../coordinators/plan-spec-segment.md), the
[design segment](../coordinators/plan-design-segment.md), and
[`sai-2-design-worker`](sai-2-design-worker.md).

## Load tree

Root: `agents/claude/budget-executor.md`, installed as `agents/budget-executor.md`. Always loaded: 10.0k; with every on-demand file: 10.0k.

Raw `fetch.js` output:

```text
agents/budget-executor.md  (1.4k)
  [skill] fetch
  sai/policies/executor-agent.md  (2.8k)
    sai/policies/subagent-worker.md  (4.2k)
      sai/policies/tool-source.md  (1.6k)
```

```mermaid
flowchart LR
    N0["agents/budget-executor.md (1.4k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/executor-agent.md (2.8k)<br/>executor contract"]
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

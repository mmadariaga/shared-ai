# `budget-executor`

| | |
|---|---|
| Kind | Budget subagent (execute-only) |
| Agent file | `agents/{harness}/budget-executor.md` → `sai/policies/executor-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-executor/SKILL.md`, loaded through [budget](../skills/budget.md) or directly |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Runs the commands it is given (tests, builds, checks, git) and returns a
low-output report. It never fixes or retries, and it never arms a warming chain.

## Flow

```mermaid
flowchart TD
    subgraph BS["budget-executor SKILL.md"]
        SP["§ Spawn prompt<br/>--report-dir + exact commands (or a goal)"]
    end
    SP --> CH
    subgraph EX["policies/executor-agent.md"]
        CH{"§ Choosing the command<br/>exact command given?"}
        CH -->|yes| RUN["Run verbatim<br/>(independent commands in parallel)"]
        CH -->|"goal only"| NAR["Narrowest low-output command"] --> RUN
        RUN --> T{"Within the shell timeout?"}
        T -->|yes| FG["Foreground"]
        T -->|no| BG["Background + log + harness wait"]
        FG & BG --> F{"§ Failure"}
        F -->|"failed"| LEAVE["Leave it: no retry, dependents skipped"]
        F --> REP["§ Report<br/>Succeeded / Failed / Skipped per command<br/>+ test tallies · warming: false"]
        LEAVE --> REP
    end
```

## Callers

[Direct Build coordinator](../coordinators/explore-direct-build.md) (suite gate,
final verification, final commit), [plan segment cycle](../coordinators/plan-cycle.md)
(mechanical checks), [`/sai-plan` coordinator](../coordinators/sai-plan.md)
(final verification), [design segment](../coordinators/plan-design-segment.md)
(plan test acceptance), [`/sai-explore`](../commands/sai-explore.md)
(`investigation-batch.md`, before crystallization).

## Load tree

```text
sai/policies/executor-agent.md  (3.4k)
  sai/policies/worker-lifecycle.md  (17.1k)
  sai/policies/worker-report-transport.md  (12.1k)
    sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/worker-report-budget.md  (5.3k)
```

The agent file also fetches `sai/policies/tool-access.md`.

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |
| Callers | see § Callers |

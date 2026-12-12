# `budget-executor`

| | |
|---|---|
| Kind | Budget subagent (execute-only) |
| Size | Always loaded: 35.5k; with every on-demand file: 80.5k. |
| Agent file | `agents/{harness}/budget-executor.md` → `sai/policies/executor-agent.md` |
| Binding skill | `skills/{claude,opencode}/budget-executor/SKILL.md`, loaded through [budget](../skills/budget.md) or directly |
| Model | `model` frontmatter of the installed agent file (default `haiku`) |

## Role

Runs the commands it is given (tests, builds, checks, git) and returns a
low-output report. It never fixes or retries, and it never arms a warming chain.

## Flow

**Prompts:** Always loaded: 7.3k; with every on-demand file: 7.3k.

```mermaid
flowchart TD
    subgraph BS["budget-executor SKILL.md (3.9k)"]
        SP["§ Spawn prompt<br/>--report-dir + exact commands (or a goal)"]
    end
    SP --> CH
    subgraph EX["policies/executor-agent.md (3.4k)"]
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
(`investigation-batch.md`, before crystallization), the
[implement segment](../coordinators/implement-segment.md) (step tests and
selection), [`/sai-build` coordinator](../coordinators/sai-build.md) (final
verification), the [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md)
(the same final verification).

## Load tree

Root: `agents/claude/budget-executor.md`, installed as `agents/budget-executor.md`. Always loaded: 35.5k; with every on-demand file: 80.5k.

Raw `fetch.js` output:

```text
agents/budget-executor.md  (0.6k)
  [skill] fetch
  sai/policies/executor-agent.md  (3.4k)
    sai/policies/worker-lifecycle.md  (17.1k)
    sai/policies/worker-report-transport.md  (11.7k)
      sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.7k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.2k)
```

```mermaid
flowchart LR
    N0["agents/budget-executor.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["policies/executor-agent.md (3.4k)<br/>executor contract"]
        N3["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N4["policies/worker-report-transport.md (11.7k)<br/>report file + hash transport"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N7["policies/stage-machine.md (12.7k)<br/>sai-state store and verbs"]
        N8["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N9["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N10["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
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
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N7,N8,N9,N10 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md)

## Links

| Node | Page |
|---|---|
| `budget` skill | [skills/budget.md](../skills/budget.md) |
| Callers | see § Callers |

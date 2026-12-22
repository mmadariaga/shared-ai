# `sai-3-red-worker` (fix RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 11.4k; with every on-demand file: 11.4k. |
| Card | `sai/commands/implement/red-worker.md` → `sai/commands/implement/worker-common.md` |
| Step file | `sai/commands/implement/steps/red-step.md` § Finding brief (pointer from `red-steps@1`) |
| Binding | `sai/orchestration/workers/bindings/red-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [implement segment](../coordinators/implement-segment.md) ¶ Fix RED, inside [`/sai-build`](../commands/sai-build.md) and [`/sai-deep-review`](../commands/sai-deep-review.md) |

## Role

Writes the failing test of a review or audit finding, or corrects a plan test
the coordinator judged wrong against the spec. It never writes plan tests (the
plan RED, [`sai-2-red-worker`](sai-2-red-worker.md), did) and never production
logic. Created only when a step first needs a test written or corrected; lives for the whole run.

## Flow

**Prompts:** Always loaded: 8.3k; with every on-demand file: 8.3k.

```mermaid
flowchart TD
    M["Step message (the first is the creation message)<br/>--report-dir (first only) · Active step: … — follow red-step.md (2.5k) · brief"]
    subgraph WC["implement/worker-common.md (3.5k) › § Step message"]
        M --> FP["Read the brief · fetch the step file once"]
    end
    FP --> FB
    subgraph RS["implement/steps/red-step.md (2.5k) › § Finding brief"]
        FB["One test per finding, named with its identifier<br/>stubs only for a new symbol"]
        FB --> TC["Narrowest test_command for these tests"]
    end
    TC --> D
    subgraph RW["implement/red-worker.md (2.3k)"]
        D{"§ Done<br/>fails by assertion?"}
        D -->|"untestable without production change,<br/>or brief contradicts plan"| NI["§ Needs input<br/>options for the coordinator"]
    end
    D -->|yes| REP
    NI --> REP
    subgraph WC2["implement/worker-common.md (3.5k) › § Report"]
        REP["subagent-reports.js put --command implement (validates first)<br/>into the named file → closing line"]
    end
    REP --> W{"Next message"}
    W -->|"next finding / corrected instruction"| M
    W -->|dispose| X["Disposed by the coordinator"]
```

**§ Allowed files:** test files, fixtures and helpers of the finding; interface
stubs with no logic; existing tests the brief names. Every other production file
is outside its write surface. It runs no git command and dispatches no subagent.

> **Links:** [implement segment](../coordinators/implement-segment.md) ·
> [sai-2-red-worker](sai-2-red-worker.md) (plan RED, same step file, § Plan brief)

## Report

Shape: `worker-report-validator.js validate --help --command implement`. `test_command` runs only this brief's
tests; `verification_receipts` only when the brief names a proof check.

## Load tree

Root: `sai/commands/implement/red-worker.md`, installed as `sai/commands/implement/red-worker.md`. Always loaded: 11.4k; with every on-demand file: 11.4k.

Raw `fetch.js` output:

```text
graph: 1 entries, 4 nodes, 0 conditional, 1 skills, 0 unresolved, 11.4k chars
sai/commands/implement/red-worker.md  (2.3k)
  sai/commands/implement/worker-common.md  (3.5k)
    [skill] token-efficient-languages
    sai/policies/code-quality-priority-stack.md  (1.7k)
  sai/policies/out-of-scope-fixes.md  (3.9k)
```

```mermaid
flowchart LR
    N0["commands/implement/red-worker.md (2.3k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (3.5k)<br/>shared worker rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N4["policies/out-of-scope-fixes.md (3.9k)"]
    end
    N0 --> N1
    N1 --> N2
    N1 --> N3
    N0 --> N4
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Implement segment (dispatcher) | [coordinators/implement-segment.md](../coordinators/implement-segment.md) |
| `/sai-build` | [commands/sai-build.md](../commands/sai-build.md) |
| `sai-2-red-worker` (plan RED) | [workers/sai-2-red-worker.md](sai-2-red-worker.md) |
| `/sai-deep-review` | [commands/sai-deep-review.md](../commands/sai-deep-review.md) |

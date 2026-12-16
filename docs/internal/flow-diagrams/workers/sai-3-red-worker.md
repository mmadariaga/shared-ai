# `sai-3-red-worker` (fix RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 18.6k; with every on-demand file: 18.6k. |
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

**Prompts:** Always loaded: 10.5k; with every on-demand file: 10.5k.

```mermaid
flowchart TD
    M["Step message (the first is the creation message)<br/>--report-dir (first only) · Active step: … — follow red-step.md (3.7k) · brief"]
    subgraph WC["implement/worker-common.md (4.7k) › § Step message"]
        M --> TI["1. task-intake: read the brief and the plan references"]
        TI --> FP["2. Fetch the pointed step file (once per session)"]
    end
    FP --> FB
    subgraph RS["implement/steps/red-step.md (3.7k) › § Finding brief"]
        FB["One test per finding, named with its identifier<br/>stubs only for a new symbol"]
        FB --> TC["Narrowest test_command for these tests"]
    end
    TC --> D
    subgraph RW["implement/red-worker.md (2.1k)"]
        D{"§ Done<br/>fails by assertion?"}
        D -->|"untestable without production change,<br/>or brief contradicts plan"| NI["§ Needs input<br/>options for the coordinator"]
    end
    D -->|yes| REP
    NI --> REP
    subgraph WC2["implement/worker-common.md (4.7k) › § Report"]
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

```yaml
status: completed | needs_input | failed | cancelled
summary: string
changed_files: string[]
test_command: string     # runs only this brief's tests
notes: string
question: string         # needs_input only
options: {label, value}[]
verification_receipts: object[]   # only when the brief names a proof check
```

## Load tree

Root: `sai/commands/implement/red-worker.md`, installed as `sai/commands/implement/red-worker.md`. Always loaded: 18.6k; with every on-demand file: 18.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 7 nodes, 0 conditional, 1 skills, 0 unresolved, 18.5k chars
sai/commands/implement/red-worker.md  (2.1k)
  sai/commands/implement/worker-common.md  (4.7k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/subagent-worker.md  (3.0k)
      sai/policies/tool-call-notes.md  (2.8k)
```

```mermaid
flowchart LR
    N0["commands/implement/red-worker.md (2.1k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (4.7k)<br/>shared worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N5["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N6["policies/subagent-worker.md (3.0k)<br/>save a report and end the turn"]
        N7["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N1 --> N5
    N1 --> N6
    N6 --> N7
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Implement segment (dispatcher) | [coordinators/implement-segment.md](../coordinators/implement-segment.md) |
| `/sai-build` | [commands/sai-build.md](../commands/sai-build.md) |
| `sai-2-red-worker` (plan RED) | [workers/sai-2-red-worker.md](sai-2-red-worker.md) |
| `/sai-deep-review` | [commands/sai-deep-review.md](../commands/sai-deep-review.md) |

# `sai-3-green-worker` (GREEN, build worker)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 20.8k; with every on-demand file: 67.9k. |
| Card | `sai/commands/implement/green-worker.md` → `sai/commands/implement/worker-common.md` |
| Step file | `sai/commands/implement/steps/green-step.md` (pointer from `green-steps@1`) |
| Binding | `sai/orchestration/workers/bindings/green-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [implement segment](../coordinators/implement-segment.md) ¶ GREEN; continued by the [`/sai-build` coordinator](../coordinators/sai-build.md) § Expert stage as the build worker; by the [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) § Expert stage the same way |

## Role

Owns the production code of the change and never writes a test. In the step
cycle it turns each step's plan tests green. Inside `/sai-build` with the expert
review answer `auto` or `ask`, the implement segment hands it over alive, and it
becomes the **build worker** that answers the expert's changes.

## Flow

**Prompts:** Always loaded: 11.0k; with every on-demand file: 11.0k.

```mermaid
flowchart TD
    C["Creation message: --report-dir + first step brief"] --> M{"Message kind"}
    M -->|"step brief (Active step: … — follow green-step.md (2.2k))"| TI
    subgraph WC["implement/worker-common.md (5.8k) › § Step message"]
        TI["1. task-intake · 2. Fetch the step file once"]
    end
    TI --> G1
    subgraph GS["implement/steps/green-step.md (2.2k)"]
        G1["1. Read the step's tests, Target State entries,<br/>specs, design decisions (SAI_LEARNINGS.md if named)"]
        G1 --> G2["2. Minimal production code<br/>replace stub bodies, never signatures"]
        G2 --> G3["3. Run test_command, iterate on production files ·<br/>then plan-proof.js run of the brief's check"]
    end
    G3 --> D
    subgraph GW["implement/green-worker.md (3.0k)"]
        D{"§ Done<br/>tests pass, receipt copied, no placeholder left?"}
        D -->|"needs a test or stub-signature change"| NI["§ Needs input<br/>failing test, contradiction, ways forward"]
        M -->|"expert-change list (/sai-build stages)"| EL["§ Expert-change list<br/>one line per entry: accept | reject — reason<br/>no file changed, changed_files: []"]
    end
    D -->|yes| REP
    NI --> REP
    EL --> REP
    subgraph WC2["implement/worker-common.md (5.8k) › § Report"]
        REP["subagent-reports.js put --command implement (validates first)<br/>→ return {path, sha256} + warming"]
    end
    REP --> W{"Next message"}
    W -->|"next step / fix round / answer"| M
    W -->|dispose| X["Disposed by the segment, or by the build coordinator<br/>when the expert stage closes"]
```

A relay that opens with a new `--report-dir` line replaces the directory it kept:
the `/sai-build` stages use their own report directory after the segment closed
its own.

> **Links:** [implement segment](../coordinators/implement-segment.md) ·
> [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [sai-expert-worker](sai-expert-worker.md) (author of the changes it answers)

## Report

```yaml
status: completed | needs_input | failed | cancelled
summary: string          # expert-change list: one "<id>: accept|reject — <reason>" per entry
changed_files: string[]
test_command: string     # repeats the brief's command
notes: string            # extra production files, closure-criterion check
verification_receipts: object[]   # only when the brief names a proof check
```

## Load tree

Root: `sai/commands/implement/green-worker.md`, installed as `sai/commands/implement/green-worker.md`. Always loaded: 20.8k; with every on-demand file: 67.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 12 nodes, 5 conditional, 1 skills, 0 unresolved, 67.9k chars
sai/commands/implement/green-worker.md  (3.0k)
  sai/commands/implement/worker-common.md  (5.8k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/worker-report-author.md  (3.2k)
      sai/policies/tool-call-notes.md  (2.8k)
    ? sai/policies/worker-report-transport.md  (12.0k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/worker-report-receiver.md  (20.2k)
      ? sai/policies/worker-report-budget.md  (5.4k)
```

```mermaid
flowchart LR
    N0["commands/implement/green-worker.md (3.0k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (5.8k)<br/>shared worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N5["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N6["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N7["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N9["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N10["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N11["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N12["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N1 --> N5
    N1 --> N6
    N6 --> N7
    N1 -.->|"Direct Build, fix RED, GREEN reports"| N8
    N8 -.->|"progress report to a step machine"| N9
    N9 --> N10
    N8 -.->|"subagent operation or report receipt"| N11
    N8 -.->|"dispatching a budget agent"| N12
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N10,N11,N12 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Implement segment (dispatcher) | [coordinators/implement-segment.md](../coordinators/implement-segment.md) |
| `/sai-build` coordinator (expert stage) | [coordinators/sai-build.md](../coordinators/sai-build.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](sai-expert-worker.md) |
| `/sai-deep-review` coordinator (expert stage) | [coordinators/sai-deep-review.md](../coordinators/sai-deep-review.md) |

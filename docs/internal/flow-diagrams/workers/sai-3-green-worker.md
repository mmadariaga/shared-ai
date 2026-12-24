# `sai-3-green-worker` (GREEN, build worker)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 9.4k; with every on-demand file: 10.3k. |
| Card | `sai/commands/implement/green-worker.md` → `sai/commands/implement/worker-common.md` |
| Step file | `sai/commands/implement/steps/green-step.md` (pointer from `green-steps@1`) |
| Binding | `sai/orchestration/workers/bindings/green-worker.md` |
| Agent file | materialized from `agents/{harness}/worker-template.md` + manifest `worker-matrix` |
| Dispatched by | [implement segment](../coordinators/implement-segment.md) ¶ GREEN; continued by the [`/sai-build` coordinator](../coordinators/sai-build.md) § Expert stage as the build worker; by the [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) § Expert stage the same way |

## Role

Owns the production code of the change and never writes a test. In the step
cycle it turns each step's plan tests green. Inside `/sai-build` and
`/sai-deep-review` with the expert review answer `auto` or `ask`, the implement
segment hands it over alive, and it becomes the **build worker** that answers
the expert's changes.

## Flow

**Prompts:** Always loaded: 7.3k; with every on-demand file: 8.2k.

```mermaid
flowchart TD
    C["Creation message: --report-dir + first step brief"] --> M{"Message kind"}
    M -->|"step brief (Active step: … — follow green-step.md (1.0k))"| TI
    subgraph WC["implement/worker-common.md (3.1k) › § Step message"]
        TI["Read the brief · fetch the step file once"]
    end
    TI --> G1
    subgraph GS["implement/steps/green-step.md (1.0k)"]
        G1["1. Read the step's tests and what the brief names<br/>(plan references or findings) · replace stub bodies<br/>(learnings policy if SAI_LEARNINGS.md is named)"]
        G1 --> G2["2. Minimal production code"]
        G2 --> G3["3. Run the tests as the card's § Done says, iterate<br/>(closure-criterion step: run the command or read the file)"]
    end
    G3 --> D
    subgraph GW["implement/green-worker.md (3.1k)"]
        D{"§ Done<br/>tests pass (proof check or test_command),<br/>receipt copied, no placeholder left?"}
        D -->|"needs a test or stub-signature change"| NI["§ Needs input<br/>failing test, contradiction, path, ways forward"]
    end
    M -->|"hand-off request (not a step; GREEN rotation)"| HF
    subgraph GH["implement/green-worker.md (3.1k) › § Hand-off"]
        HF["Write the hand-off to the path the message names<br/>(the only file written) · changed_files: [], test_command: \"\""]
    end
    M -->|"expert-change list (/sai-build, /sai-deep-review stages)"| EL
    subgraph ECL["implement/expert-change-list.md (0.9k)"]
        EL["One line per entry: accept | reject — reason<br/>no file changed, changed_files: [], test_command: \"\""]
    end
    D -->|yes| REP
    NI --> REP
    EL --> REP
    HF --> REP
    subgraph WC2["implement/worker-common.md (3.1k) › § Report"]
        REP["subagent-reports.js put --command implement (validates first)<br/>into the named file → closing line"]
    end
    REP --> W{"Next message"}
    W -->|"next step / fix round / answer"| M
    W -->|dispose| X["Disposed by the segment, or by the build coordinator<br/>when the expert stage closes"]
    style ECL stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

A rotated GREEN worker (GREEN rotation in the implement segment) writes its hand-off
and is disposed; its successor reads that file as context, not as a requirement.

The kept build worker answers the expert-change relays in the report directory
it kept from segment 1, which the implement Close leaves open until the expert
stage closes. Only a build worker created for the relay (segment 1 created none,
rotated its last one away, or the kept one is dead) gets a new directory, at its creation.

> **Links:** [implement segment](../coordinators/implement-segment.md) ·
> [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) ·
> [sai-expert-worker](sai-expert-worker.md) (author of the changes it answers)

## Report

Shape: `worker-report-validator.js validate --help --command implement`. `test_command` repeats the brief's command
and `verification_receipts` holds the last proof receipt when the brief names a proof check (card § Done); `notes`
names extra production files and the closure-criterion check. On an expert-change list (`expert-change-list.md`):
`summary` holds one `<id>: accept|reject — <reason>` line per entry, beyond the three-sentence limit, and
`test_command` is `""`.

## Load tree

Root: `sai/commands/implement/green-worker.md`, installed as `sai/commands/implement/green-worker.md`. Always loaded: 9.4k; with every on-demand file: 10.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 5 nodes, 1 conditional, 1 skills, 0 unresolved, 10.3k chars
sai/commands/implement/green-worker.md  (3.1k)
  sai/commands/implement/worker-common.md  (3.1k)
    [skill] token-efficient-languages
    sai/policies/code-quality-priority-stack.md  (1.7k)
  sai/policies/repository-artifact-scope.md  (1.5k)
  ? sai/commands/implement/expert-change-list.md  (0.9k)
```

```mermaid
flowchart LR
    N0["commands/implement/green-worker.md (3.1k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (3.1k)<br/>shared worker rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N5["commands/implement/expert-change-list.md (0.9k)<br/>verdicts on the expert's changes"]
    end
    N0 --> N1
    N1 --> N2
    N1 --> N3
    N0 --> N4
    N0 -.->|"an expert-change list arrives"| N5
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N5 lazy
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

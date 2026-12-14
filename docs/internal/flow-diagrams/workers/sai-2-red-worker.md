# `sai-2-red-worker` (plan RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 21.8k; with every on-demand file: 71.6k. |
| Card | `sai/commands/design/red-worker.md` → `sai/commands/implement/worker-common.md` |
| Binding | `sai/orchestration/workers/bindings/design-red-worker.md` |
| Step machine | `red-steps@1` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md) § Phase 2 |

## Role

Writes, once for the whole change, the interface stubs and the failing tests
that `/sai-build` later turns green. The tests are the change's oracle and the
reviewer's view of the plan.

## Flow

**Prompts:** Always loaded: 4.6k; with every on-demand file: 4.6k.

```mermaid
flowchart TD
    R["ready"] --> T["Task: every tasks.md step that lists **Scenarios**"]
    T --> AF
    subgraph RW["design/red-worker.md (4.6k)"]
        AF["§ Allowed files<br/>new tests + fixtures · stubs at Target State paths ·<br/>existing tests only for changed signatures / MODIFIED-REMOVED scenarios"]
        AF --> W["Write one test per scenario<br/>(name carries the scenario title)"]
        W --> RUN["Run each step's test command"]
        RUN --> D{"§ Done<br/>fails by assertion?"}
        D -->|"yes / regression guard"| REP["plan_tests + modified_tests + execution proof"]
        D -->|"cannot be a meaningful assertion"| NI["§ Needs input"]
    end
    REP --> ACC["Coordinator: ¶ Acceptance (E3), ¶ Modified tests (E5),<br/>¶ Scenario coverage (E6)"]
    NI --> UNW["Coordinator: ¶ Unwritable tests (E13)"]
```

> **Links:** [design segment](../coordinators/plan-design-segment.md) ·
> [sai-2-design-worker](sai-2-design-worker.md) (Target State source)

## Report

```yaml
plan_tests:
  - step: 1
    test_command: <runs only this step's tests>
    tests: [{path, name, regression_guard}]
modified_tests: [{path, reason}]
```

## Load tree

Root: `sai/commands/design/red-worker.md`, installed as `sai/commands/design/red-worker.md`. Always loaded: 21.8k; with every on-demand file: 71.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 13 nodes, 6 conditional, 1 skills, 0 unresolved, 71.5k chars
sai/commands/design/red-worker.md  (4.6k)
  sai/commands/implement/worker-common.md  (5.9k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/worker-report-author.md  (2.6k)
      sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/worker-report-transport.md  (12.0k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.2k)
  ? sai/commands/plan/validation.md  (4.2k)
```

```mermaid
flowchart LR
    N0["commands/design/red-worker.md (4.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (5.9k)<br/>shared worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N5["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N6["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N9["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N10["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N11["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N12["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
        N13["commands/plan/validation.md (4.2k)<br/>validation ownership and proof"]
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
    N0 -.->|"prepare or accept Plan proof"| N13
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N10,N11,N12,N13 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Design segment | [coordinators/plan-design-segment.md](../coordinators/plan-design-segment.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](sai-2-design-worker.md) |

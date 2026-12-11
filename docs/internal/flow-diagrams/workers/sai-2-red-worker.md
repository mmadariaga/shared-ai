# `sai-2-red-worker` (plan RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Card | `sai/commands/design/red-worker.md` → `sai/commands/implement/worker-common.md` |
| Binding | `sai/orchestration/workers/bindings/design-red-worker.md` |
| Step machine | `red-steps@1` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md) § Phase 2 |

## Role

Writes, once for the whole change, the interface stubs and the failing tests
that `/sai-build` later turns green. The tests are the change's oracle and the
reviewer's view of the plan.

## Flow

```mermaid
flowchart TD
    R["ready"] --> T["Task: every tasks.md step that lists **Scenarios**"]
    T --> AF
    subgraph RW["design/red-worker.md"]
        AF["§ Allowed files<br/>new tests + fixtures · stubs at Target State paths ·<br/>existing tests only for changed signatures / MODIFIED-REMOVED scenarios"]
        AF --> W["Write one test per scenario<br/>(name carries the scenario title)"]
        W --> RUN["Run each step's test command"]
        RUN --> D{"§ Done<br/>fails by assertion?"}
        D -->|"yes / regression guard"| REP["plan_tests + modified_tests report"]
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

```text
sai/commands/design/red-worker.md  (4.5k)
  sai/commands/implement/worker-common.md  (5.5k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/worker-report-author.md  (2.6k)
    ? sai/policies/worker-report-transport.md  (12.1k)
```

## Links

| Node | Page |
|---|---|
| Design segment | [coordinators/plan-design-segment.md](../coordinators/plan-design-segment.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](sai-2-design-worker.md) |

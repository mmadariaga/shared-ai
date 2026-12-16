# `sai-2-red-worker` (plan RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 21.1k; with every on-demand file: 25.3k. |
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
    T["Creation message: every tasks.md step that lists **Scenarios**"]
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

Root: `sai/commands/design/red-worker.md`, installed as `sai/commands/design/red-worker.md`. Always loaded: 21.1k; with every on-demand file: 25.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 8 nodes, 1 conditional, 1 skills, 0 unresolved, 25.3k chars
sai/commands/design/red-worker.md  (4.6k)
  sai/commands/implement/worker-common.md  (4.7k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/repository-artifact-scope.md  (1.5k)
    sai/policies/code-quality-priority-stack.md  (1.7k)
    sai/policies/subagent-worker.md  (3.0k)
      sai/policies/tool-call-notes.md  (2.8k)
  ? sai/commands/plan/validation.md  (4.2k)
```

```mermaid
flowchart LR
    N0["commands/design/red-worker.md (4.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (4.7k)<br/>shared worker rules"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N5["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N6["policies/subagent-worker.md (3.0k)<br/>save a report and end the turn"]
        N7["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["commands/plan/validation.md (4.2k)<br/>validation ownership and proof"]
    end
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N1 --> N4
    N1 --> N5
    N1 --> N6
    N6 --> N7
    N0 -.->|"prepare or accept Plan proof"| N8
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Design segment | [coordinators/plan-design-segment.md](../coordinators/plan-design-segment.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](sai-2-design-worker.md) |

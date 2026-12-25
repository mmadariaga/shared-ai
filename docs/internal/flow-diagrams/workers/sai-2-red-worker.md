# `sai-2-red-worker` (plan RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 17.6k; with every on-demand file: 46.9k. |
| Card | `sai/commands/design/red-worker.md` → `sai/commands/implement/worker-common.md` |
| Step file | `sai/commands/implement/steps/red-step.md` § Plan brief (pointer from `red-steps@1`) |
| Binding | `sai/orchestration/workers/bindings/design-red-worker.md` |
| Step machine | `red-steps@1` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md) § Phase 2 |

## Role

Writes, one step at a time, the interface stubs and the failing tests
that `/sai-build` later turns green. The tests are the change's oracle and the
reviewer's view of the plan.

## Flow

**Prompts:** Always loaded: 25.7k; with every on-demand file: 25.7k.

```mermaid
flowchart TD
    T["First pending step or closure, verified Test Command<br/>successor reads hand-off and accumulated assignments"]
    T --> AF
    subgraph RW["design/red-worker.md (8.5k)"]
        AF["§ Allowed files<br/>the one source of the test bound and the stub rule<br/>§ Decisions: owns design.md"]
        AF --> W["Decide interfaces, write stubs and one test per scenario<br/>(name per red-step.md (3.2k) § Plan brief)"]
        W --> RUN["§ Report<br/>run each step's test command"]
        RUN --> COV>"scenario-coverage.js step; change at closure"]
        COV --> D{"§ Done<br/>fails by assertion, coverage clean or n/a?"}
        TK -->|"message supplies check IDs"| PROOF>"plan-proof.js run → verification_receipts"]
        AF -->|"no tests apply"| TK
        D -->|"yes / regression guard"| TK["§ Order<br/>complete tasks.md at closure (steps/tasks.md (14.0k))"]
        TK --> REP["plan_tests + modified_tests"]
        PROOF --> REP
        D -->|"cannot be a meaningful assertion"| NI["§ Needs input"]
    end
    REP --> ACC["Coordinator: ¶ Acceptance (E3), ¶ Modified tests (E5),<br/>¶ Scenario coverage (E6)"]
    NI --> UNW["Coordinator: ¶ Unwritable tests (E5)"]
    ACC -->|"plan-tests fix attempt"| RW
    ACC -->|"write-back, more steps"| NEXT{"Rotate?"}
    NEXT -->|yes| HO["§ Hand-off → successor"] --> T
    NEXT -->|no| AF
    UNW -->|"answer"| RW
```

> **Links:** [design segment](../coordinators/plan-design-segment.md) ·
> [sai-2-design-worker](sai-2-design-worker.md) (source of the Decisions)

## Report

Shape: `worker-report-validator.js validate --help --command implement`. `test_command` repeats the command of the
first `plan_tests` entry, or the approved manifest verification for closure-only plans.

## Load tree

Root: `sai/commands/design/red-worker.md`, installed as `sai/commands/design/red-worker.md`. Always loaded: 17.6k; with every on-demand file: 46.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 9 nodes, 5 conditional, 1 skills, 0 unresolved, 46.8k chars
sai/commands/design/red-worker.md  (8.5k)
  sai/commands/implement/worker-common.md  (3.5k)
    [skill] token-efficient-languages
    sai/policies/code-quality-priority-stack.md  (1.7k)
  sai/policies/out-of-scope-fixes.md  (3.9k)
  ? sai/commands/design/steps/tasks.md  (14.0k)
    ? sai/policies/tool-resolution.md  (7.8k)
      ? sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/tool-source.md  (1.6k)
    ? sai/policies/tool-results.md  (3.2k)
```

```mermaid
flowchart LR
    N0["commands/design/red-worker.md (8.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (3.5k)<br/>shared worker rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
        N4["policies/out-of-scope-fixes.md (3.9k)"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N5["commands/design/steps/tasks.md (14.0k)"]
        N6["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/tool-source.md (1.6k)"]
        N9["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N1 --> N2
    N1 --> N3
    N0 --> N4
    N0 -.->|"on demand"| N5
    N5 --> N6
    N6 --> N7
    N6 --> N8
    N5 -.->|"before reading a tool result"| N9
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N5,N6,N7,N8,N9 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Design segment | [coordinators/plan-design-segment.md](../coordinators/plan-design-segment.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](sai-2-design-worker.md) |

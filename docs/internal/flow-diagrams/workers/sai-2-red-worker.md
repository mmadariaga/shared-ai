# `sai-2-red-worker` (plan RED)

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 10.1k; with every on-demand file: 10.1k. |
| Card | `sai/commands/design/red-worker.md` → `sai/commands/implement/worker-common.md` |
| Step file | `sai/commands/implement/steps/red-step.md` § Plan brief (pointer from `red-steps@1`) |
| Binding | `sai/orchestration/workers/bindings/design-red-worker.md` |
| Step machine | `red-steps@1` |
| Dispatched by | [design segment](../coordinators/plan-design-segment.md) § Phase 2 |

## Role

Writes, once for the whole change, the interface stubs and the failing tests
that `/sai-build` later turns green. The tests are the change's oracle and the
reviewer's view of the plan.

## Flow

**Prompts:** Always loaded: 6.4k; with every on-demand file: 6.4k.

```mermaid
flowchart TD
    T["Creation message: one brief for every tasks.md step that lists **Scenarios**"]
    T --> AF
    subgraph RW["design/red-worker.md (4.1k)"]
        AF["§ Allowed files<br/>the one source of the test bound and the stub rule"]
        AF --> W["Write one test per scenario<br/>(name per red-step.md (2.4k) § Plan brief)"]
        W --> RUN["§ Report<br/>run each step's test command"]
        RUN --> COV>"scenario-coverage.js change"]
        COV --> D{"§ Done<br/>fails by assertion, coverage clean or n/a?"}
        D -->|"message supplies check IDs"| PROOF>"plan-proof.js run → verification_receipts"]
        D -->|"yes / regression guard"| REP["plan_tests + modified_tests"]
        PROOF --> REP
        D -->|"cannot be a meaningful assertion"| NI["§ Needs input"]
    end
    REP --> ACC["Coordinator: ¶ Acceptance (E3), ¶ Modified tests (E5),<br/>¶ Scenario coverage (E6)"]
    NI --> UNW["Coordinator: ¶ Unwritable tests (E13)"]
    ACC -->|"plan-tests fix attempt"| RW
    UNW -->|"answer"| RW
```

> **Links:** [design segment](../coordinators/plan-design-segment.md) ·
> [sai-2-design-worker](sai-2-design-worker.md) (Target State source)

## Report

Shape: `worker-report-validator.js validate --help --command implement`. `test_command` repeats the command of the
first `plan_tests` entry.

## Load tree

Root: `sai/commands/design/red-worker.md`, installed as `sai/commands/design/red-worker.md`. Always loaded: 10.1k; with every on-demand file: 10.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 3 nodes, 0 conditional, 1 skills, 0 unresolved, 10.1k chars
sai/commands/design/red-worker.md  (4.1k)
  sai/commands/implement/worker-common.md  (4.3k)
    [skill] token-efficient-languages
    sai/policies/code-quality-priority-stack.md  (1.7k)
```

```mermaid
flowchart LR
    N0["commands/design/red-worker.md (4.1k)"]
    subgraph ALWAYS["Always loaded"]
        N1["commands/implement/worker-common.md (4.3k)<br/>shared worker rules"]
        N2["🔗 token-efficient-languages skill"]
        N3["policies/code-quality-priority-stack.md (1.7k)<br/>quality rule priority"]
    end
    N0 --> N1
    N1 --> N2
    N1 --> N3
```

> **Links:** [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| Design segment | [coordinators/plan-design-segment.md](../coordinators/plan-design-segment.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](sai-2-design-worker.md) |

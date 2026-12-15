# Implement segment coordinator

| | |
|---|---|
| Kind | Coordinator card (segment), followed in the main session of the composing command |
| Size | Always loaded: 142.6k; with every on-demand file: 206.5k. |
| Card | `sai/commands/implement/coordinator.md` |
| Invoked by | [`/sai-build` coordinator](sai-build.md) § Segments 1; [`/sai-deep-review` coordinator](sai-deep-review.md) as its fix segment (with **Composition reports**) |
| Workers | [`sai-3-green-worker`](../workers/sai-3-green-worker.md) (when the first step needs production code), [`sai-3-red-worker`](../workers/sai-3-red-worker.md) (only when a test must be written or corrected) |
| State machines | `implement-run@1` (key `implement-{name}`), `red-steps@1`, `green-steps@1` |
| Step files | `sai/commands/implement/steps/red-step.md`, `green-step.md` (sent as `next.follow` pointers, never fetched here) |

## Role

Implements a planned change end to end with no human in the loop. The plan RED
of `/sai-plan` already committed the stubs and the failing plan tests; each step
here has GREEN write the production code that turns its tests green, reviews
the step, and commits it locally. After the tasks it applies the open fixable
findings of the audit reports through the same cycle. It runs no full suite:
the calling command's final verification does.

## 1. Start

**Prompts:** Always loaded: 47.8k; with every on-demand file: 47.8k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (47.8k) › § Start"]
        S1["1. Opened run<br/>Use build-open's run, report directory and recorded Implement baseline"]
        S1 -->|recovered| RES[["🔗 § Resuming (section 5)"]]
        S1 --> S3["2. Work<br/>tasks, scoped findings, design check"]
        S3 -->|"all tasks checked, no open finding:<br/>no test command, no test"| CLOSE[["🔗 § Close (section 4)"]]
        S3 --> S4>"3. Git<br/>plan-git.js baseline --build-dir (recorded or existing)"]
        S4 --> S5>"4. Test command (when a step first runs tests)<br/>test-select.js command → test-command.json in the build directory"]
    end
    S5 --> CYC[["🔗 § The step cycle (section 2)"]]

```

The composing command supplies the accepted `change_name`, an optional
`parent_branch`, and a successful `build-open` verdict. Inside `/sai-build`,
the outer coordinator runs the entry verdict, inspects ownership and resolves
both answers before fetching this card. One opening records the applicable
fields before Start (see
[`/sai-build` § 2](../commands/sai-build.md#2-questions-before-the-first-worker)).

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [`/sai-build`](../commands/sai-build.md) ·
> [section 2](#2-the-step-cycle) · [section 4](#4-close) · [section 5](#5-resuming-and-obstacles)

## 2. The step cycle

**Prompts:** Always loaded: 47.8k; with every on-demand file: 47.8k.

One step is normally one `## Step N` of `tasks.md`: brief → (fix RED) → GREEN →
review → commit.

```mermaid
flowchart TD
    subgraph SC["coordinator.md (47.8k) › § The step cycle"]
        B["Brief + emit step-start<br/>scenarios, tests, Test Command, Target State entries,<br/>writable production paths, report name step-{n}-{role}-{k}"]
        B --> VO{"¶ Verification-only step<br/>Files Affected = None?"}
        VO -->|yes| VCH["Check the closure criterion yourself"] --> COM
        VO -->|no| PT{"¶ Plan tests of the step<br/>own Test Command: red by assertion?"}
        PT -->|"compile error, or an incorrect passing test"| FR
        PT -->|"all green and covered: close without GREEN"| RV
        PT -->|"red as planned"| NR
        NR{"Needs a new test?<br/>(finding or wrong plan test)"}
        NR -->|yes| FR["🔗 ¶ Fix RED<br/>sai-3-red-worker writes the failing test (+ receipt)"]
        FR --> FRC{"Fails by assertion?<br/>verified proof or own run · scope"}
        FRC -->|"no: corrected instruction"| FR
        FRC -->|"passes, behavior already exists (own run):<br/>commit the test, close without GREEN"| RV
        FRC -->|yes| GR
        NR -->|no| GR["🔗 ¶ GREEN<br/>sai-3-green-worker writes production code + runs its proof check"]
        GR --> PV>"¶ Proof · ¶ Git attribution<br/>plan-proof.js verify (else own run) ·<br/>plan-git.js scope: adopt · restore guarded from the pre-GREEN snapshot · escalate unknown"]
        PV --> TS["¶ Test selection<br/>test-select.js select; run what proof does not cover"]
        TS --> SF{"¶ Step failures<br/>own tests pass? others new?"}
        SF -->|"new failure"| GR
        SF -->|"pre-existing / flaky (swap → rerun → restore)"| RV
        SF -->|green| RV
        subgraph RVP["¶ Review: incremental passes"]
            RV>"Structural: ¶ Scenario coverage first<br/>scenario-coverage.js step (first pass, or a delta that touches a test)"] --> RVJ["then the rest of the structural judgment ·<br/>empirical: exercise the behavior"]
        end
        RVJ --> OF{"Open findings<br/>and fix round < 3?"}
        OF -->|"production defect"| GR
        OF -->|"wrong or missing test"| FR
        OF -->|"none, or after round 3 (→ findings.md)"| COM>"¶ Commit<br/>tasks.md checkboxes, **Verified** ·<br/>plan-git.js checkpoint (own message, private index) ·<br/>leftover: follow-up commit or escalate · emit step-done"]
    end
    COM --> NEXT{"Unchecked task left?"}
    NEXT -->|yes| B
    NEXT -->|no| CHG>"scenario-coverage.js change"]
    CHG --> AUD[["🔗 § Audit findings (section 3)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FR,GR,TS,SF,RVJ subagent
```

**¶ Git attribution:** nothing is staged in the real index; `plan-git.js` takes a
snapshot before and a scope after every worker intervention and makes each step
commit in a private index, so ignored, dirty-baseline and user-staged paths stay
as they were. Every worker message opens with `Active step: <stage> — follow
<next.follow>` from `red-steps@1` or `green-steps@1`; the first one to each
worker also opens with `--report-dir`. Reports come back as `{path, sha256}` and
are read only through `subagent-reports.js receive`.

> **Links:** [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [section 3](#3-audit-findings-and-workers)

## 3. Audit findings and workers

**Prompts:** Always loaded: 47.8k; with every on-demand file: 47.8k.

```mermaid
flowchart TD
    subgraph AF["coordinator.md (47.8k) › § Audit findings"]
        A0["review.md · security.md · performance.md · accessibility.md<br/>open fixable findings, EXCLUDED skipped"]
        A0 --> A1{"Fix touches only plan artifacts?"}
        A1 -->|yes| A2["Coordinator edits them itself"]
        A1 -->|no| A3[["🔗 One step cycle per finding (section 2)<br/>fix RED first when a test can pin it"]]
        A2 & A3 --> A4["Commit carries the fix + the fixed mark"]
    end
    subgraph WK["coordinator.md (47.8k) › § Workers"]
        W1["🔗 green-worker binding<br/>creates sai-3-green-worker at the first GREEN step"]
        W2["🔗 red-worker binding (Fetch?)<br/>creates sai-3-red-worker when a step first needs a test written or corrected"]
        W1 & W2 --> HS["¶ Handles<br/>right after creation (first brief in the creation message):<br/>record ref=worker role, handle, reason"]
        HS --> WD["¶ Dispose points<br/>on replacement · at Close step 5"]
        HS --> WP["¶ Writable paths of the watch<br/>one file per step: relaunch the watch with the new step's brief"]
    end
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class W2 lazysub
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class W1,W2 subagent
```

> **Links:** [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) · [section 2](#2-the-step-cycle)

## 4. Close

**Prompts:** Always loaded: 47.8k; with every on-demand file: 52.9k.

```mermaid
flowchart TD
    subgraph CL["coordinator.md (47.8k) › § Close"]
        C1["1. Inherent-risk ratings<br/>only when an audit finding was fixed and review.md is in scope"]
        C1 --> C2["2. Promote learnings<br/>SAI_LEARNINGS.md from qualifying deviations"]
        C2 --> C3{"3. Decision records<br/>outermost command?"}
        C3 -->|"inside /sai-build or /sai-deep-review"| C4
        C3 -.->|"invoked directly"| DRC["decision-record-creation.md (5.0k)"]
        DRC --> C4["4. Read deviations, overrides, findings<br/>inside Build: pending-findings.md → build directory"]
        C4 --> C5D["5. Stop the proof broker · dispose GREEN, fix RED, live explorer<br/>(keep GREEN only when completed and the caller's expert stage runs next)"]
        C5D --> C5{"Run completed?"}
        C5 -->|yes| C5R["Remove the run directory · close the report directory"]
        C5 -->|"stopped, blocked, unanswered escalation"| C5K["Keep both directories"]
        C5R & C5K --> C6["6. Prepare the closing report"]
        C6 --> C7["7. Emit close · reset step machines"]
    end
    C7 --> L{"Caller"}
    L -->|"/sai-build or /sai-deep-review"| HAND[["caller prints the report once<br/>session stays open"]]
    L -->|direct| DONE["Print the report · Implement done."]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class C1,C2,DRC lazy
```

> **Links:** [`/sai-build` coordinator](sai-build.md)

## 5. Resuming and obstacles

**Prompts:** Always loaded: 47.8k; with every on-demand file: 47.8k.

```mermaid
flowchart TD
    subgraph RS["coordinator.md (47.8k) › § Resuming"]
        R1[("After compaction: implement-inspect with held generation")] --> R2>"restore a pending swap record"]
        REC["Recovery verdict already restored swaps"] --> R3
        R2 --> R3["Commits, checkboxes, fixed marks win over the store"]
        R4["Recreate workers (reason resume) + hand-over summary"]
        R3 --> RD{"report directory of the run view still there?"}
        RD -->|no| RR["stop: Rerun /sai-{caller} {name}"]
        RD -->|yes| DSP>"Dispose the role's last recorded handle (one batch):<br/>stop call + retire-handle on run.report_dirs<br/>(No task found / none = disposed; opencode-routed: retire only)"]
        DSP --> R4
        R4 --> R5["Restart at the first unchecked task or open finding"]
    end
    subgraph OB["coordinator.md (47.8k) › § Obstacles"]
        O1["step-{n} · test-command · git · final-suite (failed restore of the base check)"] --> O2["3 attempts: corrected instruction · plan edit ·<br/>override · new worker (handover-{role}-{k}.md)"]
        O2 --> O3(["escalate → continue / stop"])
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class R4 subagent
```

> **Links:** none beyond this page.

## Load tree

Root: `sai/commands/implement/coordinator.md`, installed as `sai/commands/implement/coordinator.md`. Always loaded: 142.6k; with every on-demand file: 206.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 25 nodes, 10 conditional, 4 skills, 0 unresolved, 206.5k chars
sai/commands/implement/coordinator.md  (47.8k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget-executor
  [skill] budget-explorer
  sai/policies/tool-resolution.md  (7.8k)
    sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/obstacle-escalation.md  (6.4k)
  sai/policies/test-execution.md  (15.5k)
  sai/policies/finding-state.md  (3.5k)
  sai/policies/incremental-review.md  (4.4k)
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
  sai/policies/worker-report-transport.md  (12.0k)
    ? sai/policies/worker-report-author.md  (3.2k)
    ? sai/policies/worker-report-budget.md  (5.4k)
  sai/policies/artifact-review-contract.md  (4.8k)
  sai/orchestration/workers/bindings/green-worker.md  (3.4k)
    sai/policies/worker-lifecycle.md  (17.5k)
  ? sai/policies/tool-results.md  (3.0k)
  ? sai/commands/implement/proof.md  (3.3k)
  ? sai/orchestration/workers/bindings/red-worker.md  (3.4k)
    ? sai/policies/worker-report-receiver.md  (20.2k)
    ? sai/policies/opencode-dispatch.md  (7.3k)
  ? sai/policies/inherent-risk.md  (5.2k)
  ? sai/policies/sai-learnings-format.md  (7.9k)
  ? sai/policies/decision-record-creation.md  (5.0k)
```

```mermaid
flowchart LR
    N0["commands/implement/coordinator.md (47.8k)<br/>implement segment"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["🔗 budget-executor skill"]
        N6["🔗 budget-explorer skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N9["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N10["policies/test-execution.md (15.5k)<br/>choose, run, classify tests"]
        N11["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N12["policies/incremental-review.md (4.4k)<br/>review passes and deltas"]
        N13["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N14["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N15["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N18["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N19["🔗 orchestration/workers/bindings/green-worker.md (3.4k)<br/>binding: creates sai-3-green-worker"]
        N20["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N16["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N17["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N21["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N22["commands/implement/proof.md (3.3k)<br/>worker test runs with execution proof"]
        N23["🔗 orchestration/workers/bindings/red-worker.md (3.4k)<br/>binding: creates sai-3-red-worker"]
        N24["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N25["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N26["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N27["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
        N28["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N0 --> N6
    N0 --> N7
    N7 --> N8
    N0 --> N9
    N0 --> N10
    N0 --> N11
    N0 --> N12
    N0 --> N13
    N13 --> N14
    N0 --> N15
    N15 -.->|"saving a report as a routed worker"| N16
    N15 -.->|"dispatching a budget agent"| N17
    N0 --> N18
    N0 --> N19
    N19 --> N20
    N0 -.->|"before reading a tool result"| N21
    N0 -.->|"first worker run of a step's tests"| N22
    N0 -.->|"a step first needs a test written or corrected"| N23
    N23 -.->|"subagent operation or report receipt"| N24
    N23 -.->|"route query answers opencode"| N25
    N0 -.->|"Close 1, audit finding fixed"| N26
    N0 -.->|"Close 2, a deviation qualifies"| N27
    N0 -.->|"Close 3, invoked directly"| N28
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N16,N17,N21,N22,N23,N24,N25,N26,N27,N28 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-build` coordinator (caller) | [coordinators/sai-build.md](sai-build.md) |
| `/sai-build` (command) | [commands/sai-build.md](../commands/sai-build.md) |
| `sai-3-green-worker`, `sai-3-red-worker` | [sai-3-green-worker](../workers/sai-3-green-worker.md) · [sai-3-red-worker](../workers/sai-3-red-worker.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| `/sai-deep-review` coordinator (fix segment caller) | [coordinators/sai-deep-review.md](sai-deep-review.md) |

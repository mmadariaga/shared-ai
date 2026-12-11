# `/sai-plan` coordinator (`sai-plan-coordinator`)

| | |
|---|---|
| Kind | Coordinator. Main session of `/sai-plan`, or a subagent created by the `/sai-explore` Plan - Unattended route |
| Size | Always loaded: 115.1k; with every on-demand file: 304.3k. |
| Card | `sai/commands/plan/coordinator.md` |
| Satellites | `cycle.md`, `issue-import.md`, `publication.md`, `worker-common.md` (same folder) |
| Agent file (subagent mode) | `sai-plan-coordinator`, materialized from the manifest `worker-matrix` |
| Segments | [spec segment](plan-spec-segment.md) → [design segment](plan-design-segment.md), both on the [plan segment cycle](plan-cycle.md) |
| State machine | `plan-run@1`, session key `plan-{name}` |
| Command page | [commands/sai-plan.md](../commands/sai-plan.md) (wrapper, standalone questions) |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Turns one change document into the full plan of a change with no human in the
loop: `proposal.md` and `specs/` (spec segment), then `design.md`, `tasks.md`,
the interface stubs and the failing plan tests (design segment). The plan stage
then reviews the whole plan once and squashes it into one local commit. A human
is needed only for force majeure.

## 1. Modes

**Prompts:** Always loaded: 25.5k; with every on-demand file: 25.5k.

```mermaid
flowchart TD
    IN["Invocation: arguments_value"] --> M{"First task line is<br/>--report-dir &lt;path&gt;?"}
    M -->|no| STD["🔗 Standalone /sai-plan<br/>(main session, may ask the user)"]
    M -->|yes| SUB
    subgraph SM["coordinator.md (25.5k) › § Subagent mode"]
        SUB["🔗 Created by /sai-explore Plan - Unattended"]
        SUB --> NH["¶ No human, one question<br/>every question → needs_input report"]
        NH --> SP["¶ Segment progress<br/>progress-sai-1.yaml, progress-sai-2.yaml<br/>(end turn; wait for 'Continue the run.')"]
        SP --> SC["¶ Close<br/>completed: closing_report + build_command"]
        SUB -.-> AB["¶ Abort<br/>dispose workers → cancelled"]
    end
    STD & SUB --> START[["🔗 § Start (section 2)"]]
```

> **Links:** standalone [`/sai-plan`](../commands/sai-plan.md) ·
> caller [`/sai-explore`](../commands/sai-explore.md#6-plan---unattended-route) ·
> [section 2](#2-start-and-answers)

## 2. Start and answers

**Prompts:** Always loaded: 25.5k; with every on-demand file: 32.1k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (25.5k) › § Start"]
        CL0["¶ Chat language<br/>(or the task message's Chat language: line)"]
        CL0 --> S1["1. Drop --fast-track / --supervised<br/>reject --overview-lang · take --publish,<br/>--build-publish, --expert-review"]
        S1 --> S2{"2. Exactly one https URL?"}
        S2 -.->|yes| II[["issue-import.md (6.6k)<br/>imports a Ready-to-propose issue as a document"]]
        S2 -->|no| S3
        II --> S3{"3. What does openspec/changes/{name}/ hold?"}
        S3 -->|"proposal + specs, or skip_specs"| DONE1["Spec segment counts as done"]
        S3 -->|"nothing + document"| RUN1["Spec segment runs"]
        S3 -->|"nothing + name / partial"| STOP["Cannot start … (end, nothing written)"]
        DONE1 & RUN1 --> S4[("4. Open the run<br/>plan-{name}, run dir, base.txt")]
        S4 --> S5["5. Start-up questions<br/>(standalone URL path only)"]
    end
    S5 --> ER
    subgraph ANS["coordinator.md (25.5k)"]
        ER{"§ Expert review answer<br/>--expert-review → recorded → expertReview.plan → ask"}
        ER --> PA{"§ Publication answer<br/>--publish → recorded → pr.publishAfterRun → ¶ The question"}
        PA --> REC[("plan-run@1 kind=publication")]
    end
    REC --> SEG[["🔗 § Segments (section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class II,ER lazy
```

In subagent mode both answers arrive resolved (`--publish`, `--expert-review`)
and nothing is asked.

> **Links:** [from-backlog](../skills/from-backlog.md) (the URL import reuses its
> provider registry) · [to-backlog](../skills/to-backlog.md) (`issue-import.md`
> assignment, tool only) ·
> [section 3](#3-segments-and-plan-stage)

## 3. Segments and plan stage

**Prompts:** Always loaded: 25.5k; with every on-demand file: 55.0k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (25.5k) › § Segments"]
        G1{"1. Spec segment runs?"}
        G1 -.->|yes| SPEC[["🔗 spec/coordinator.md (9.0k)"]]
        G1 -->|counted as done| G2
        SPEC -->|completed| G2["2. Design segment"]
        SPEC -->|"failed, stopped, blocked"| SEND["Print its report, no closing line,<br/>no design segment"]
        G2 -.-> DES[["🔗 design/coordinator.md (15.6k)"]]
        DES --> G3["3. Plan stage"]
    end
    G3 --> T1
    subgraph PS["coordinator.md (25.5k) › § Plan stage: one temporary commit and one expert review"]
        T1["1. Temporary commit T1<br/>docs(plan): temporary commit of the plan"]
        T1 --> X{"2. Expert review of the whole plan<br/>answer auto / ask?"}
        X -->|no| V
        X -->|yes| XR["🔗 sai-adversarial-expert-review-worker<br/>mutations mode over the plan paths"]
        XR --> OOP["¶ Out-of-path check (after every pass)<br/>undo changes outside the plan paths"]
        OOP --> REL["Changes → design worker: accept / reject"]
        REL --> RND{"round < 3 and<br/>rejected changes?"}
        RND -->|yes| XR
        RND -->|no| AQ(["Under ask, a disagreement left:<br/>keep or revert the expert's final corrections"])
        AQ --> T2["3. Temporary commit T2<br/>(only if the expert changed files)"]
        T2 --> V>"4. Final verification<br/>openspec validate · check-delta-headers ·<br/>scenario-coverage · plan tests red by assertion"]
        V -->|"fails, answer no"| STOPV["6. Stop on a failed verification<br/>temporary commits stay"]
        V -->|"fails, auto or ask"| VX["🔗 Expert correction, ≤ 3 rounds<br/>sai-adversarial-expert-review-worker · out-of-path check<br/>· test changes relayed to the design worker"]
        VX -->|"passes"| FC
        VX -->|"fails after the last round"| STOPV
        V -->|passes| FC["5. Final commit<br/>reset --soft base → docs(plan): add the plan for {name}"]
    end
    FC --> CL
    subgraph CLOSE["coordinator.md (25.5k) › § Close"]
        CL["¶ Telemetry"] --> BH["🔗 ¶ Build hint<br/>/sai-build {name} {build_publish}"]
        BH --> PUB{"¶ Publication<br/>answer = yes?"}
        PUB -.->|yes| PP[["🔗 plan/publication.md (5.0k) → to-pr § 5 (draft)"]]
        PUB -->|no| LINE["Closing line: Plan done in openspec/changes/{name}/ …"]
        PP --> LINE
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class SPEC,DES,X,CL,PP lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR,REL,V,VX subagent
```

Segments exchange only the artifacts on disk. The spec worker is disposed when
its segment closes; the design worker and the plan RED live until the plan stage
closes, because the expert's feedback goes to the design worker.

> **Links:** [spec segment](plan-spec-segment.md) ·
> [design segment](plan-design-segment.md) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [budget-executor](../workers/budget-executor.md) (final verification) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](../commands/sai-build.md) (build hint)

## 4. Subagent exchange with `/sai-explore`

**Prompts:** Always loaded: 62.3k; with every on-demand file: 62.3k.

```mermaid
sequenceDiagram
    participant E as /sai-explore (route)<br/>steps/pipeline-plan-unattended.md (12.2k)
    participant S as spec segment<br/>spec/coordinator.md (9.0k)
    participant D as design segment<br/>design/coordinator.md (15.6k)
    box rgba(37,99,235,0.12) Subagents
        participant P as sai-plan-coordinator<br/>plan/coordinator.md (25.5k)
    end
    E->>P: --report-dir, --document-file, --document-hash,<br/>--publish, --build-publish, --expert-review
    P->>S: run (sai-1-spec-proposal-worker)
    S-->>P: artifacts on disk
    P-->>E: progress-sai-1.yaml
    E->>P: Continue the run.
    P->>D: run (sai-2-design-worker, sai-2-red-worker)
    D-->>P: artifacts on disk
    P-->>E: progress-sai-2.yaml
    E->>P: Continue the run.
    P->>P: plan stage, telemetry, publication
    P-->>E: completed (closing_report, build_command)
```

## Load tree

Root: `sai/commands/plan/coordinator.md`, installed as `sai/commands/plan/coordinator.md`. Always loaded: 115.1k; with every on-demand file: 304.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 29 nodes, 24 conditional, 3 skills, 0 unresolved, 304.3k chars
sai/commands/plan/coordinator.md  (25.5k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (27.3k)
  sai/commands/plan/cycle.md  (19.5k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
  ? sai/policies/worker-report-author.md  (2.6k)
  ? sai/commands/plan/issue-import.md  (6.6k)
    ? sai/policies/backlog-implementation-start.md  (11.5k)
  ? sai/policies/adversarial-expert-review.md  (27.1k)
    ? sai/orchestration/workers/bindings/adversarial-expert-review-worker.md  (2.6k)
      ? sai/policies/worker-lifecycle.md  (17.1k)
      ? sai/policies/opencode-dispatch.md  (6.8k)
    ? sai/policies/stage-machine-documents.md  (10.0k)
      ? sai/policies/stage-machine.md  (12.5k)
      ? sai/policies/tool-results.md  (3.0k)
  ? sai/commands/spec/coordinator.md  (9.0k)
    ? sai/policies/remember.md  (2.8k)
      ? [skill] token-efficient-languages
    ? [skill] safe-operations
    ? [skill] budget
    ? sai/policies/stage-machine-steps.md  (5.6k)
    ? sai/policies/issue-format.md  (23.8k)
    ? sai/orchestration/workers/bindings/spec-worker.md  (2.6k)
    ? sai/policies/block-hygiene-judgment.md  (3.9k)
  ? sai/commands/design/coordinator.md  (15.6k)
    ? sai/orchestration/workers/bindings/design-worker.md  (2.6k)
    ? sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
  ? sai/policies/change-telemetry.md  (15.9k)
  ? sai/commands/plan/publication.md  (5.0k)
```

```mermaid
flowchart LR
    N0["commands/plan/coordinator.md (25.5k)<br/>plan card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/cache-warming.md (27.3k)<br/>prompt-cache warming"]
        N5["🔗 commands/plan/cycle.md (19.5k)<br/>segment cycle"]
        N6["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N7["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N9["commands/plan/issue-import.md (6.6k)<br/>issue URL import"]
        N10["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N11["policies/adversarial-expert-review.md (27.1k)<br/>expert review checkpoint"]
        N12["🔗 orchestration/workers/bindings/adversarial-expert-review-worker.md (2.6k)<br/>binding: creates sai-adversarial-expert-review-worker"]
        N13["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N14["policies/opencode-dispatch.md (6.8k)<br/>opencode-routed agents"]
        N15["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N16["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N17["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N18["🔗 commands/spec/coordinator.md (9.0k)<br/>spec segment"]
        N19["policies/remember.md (2.8k)<br/>standing session rules"]
        N20["🔗 token-efficient-languages skill"]
        N21["🔗 safe-operations skill"]
        N22["🔗 budget skill"]
        N23["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N24["policies/issue-format.md (23.8k)<br/>change document format"]
        N25["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N26["policies/block-hygiene-judgment.md (3.9k)<br/>flagged-line verdicts"]
        N27["🔗 commands/design/coordinator.md (15.6k)<br/>design segment"]
        N28["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N29["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
        N30["policies/change-telemetry.md (15.9k)<br/>telemetry.md"]
        N31["commands/plan/publication.md (5.0k)<br/>draft PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N5 --> N7
    N0 -.->|"subagent mode"| N8
    N0 -.->|"request is one https URL"| N9
    N9 -.->|"assign or replace answer"| N10
    N0 -.->|"expert review answer, plan stage"| N11
    N11 --> N12
    N12 --> N13
    N12 -.->|"route query answers opencode"| N14
    N11 -.->|"document registration, amendment, or export"| N15
    N15 --> N16
    N15 -.->|"before reading a tool result"| N17
    N0 -.->|"spec segment runs"| N18
    N18 --> N19
    N19 --> N20
    N18 --> N21
    N18 --> N22
    N18 --> N23
    N18 --> N24
    N18 --> N25
    N18 -.->|"check flags lines"| N26
    N0 -.->|"design segment starts"| N27
    N27 --> N28
    N27 --> N29
    N0 -.->|"close"| N30
    N0 -.->|"answer yes, both segments done"| N31
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](plan-cycle.md) ·
> [plan-design-segment](plan-design-segment.md) ·
> [plan-spec-segment](plan-spec-segment.md) ·
> [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
> [budget](../skills/budget.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-plan` (standalone command) | [commands/sai-plan.md](../commands/sai-plan.md) |
| `/sai-explore` (Plan - Unattended route) | [commands/sai-explore.md](../commands/sai-explore.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](plan-cycle.md) |
| Spec segment | [coordinators/plan-spec-segment.md](plan-spec-segment.md) |
| Design segment | [coordinators/plan-design-segment.md](plan-design-segment.md) |
| `sai-adversarial-expert-review-worker` | [workers/sai-adversarial-expert-review-worker.md](../workers/sai-adversarial-expert-review-worker.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](../workers/sai-2-design-worker.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| from-backlog, to-backlog, to-pr | [from-backlog](../skills/from-backlog.md) · [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) |
| new-change-branch (`issue-import.md` start-up questions) | [skills/new-change-branch.md](../skills/new-change-branch.md) |
| `/sai-build` (build hint target) | [commands/sai-build.md](../commands/sai-build.md) |

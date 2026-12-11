# `/sai-plan` coordinator (`sai-plan-coordinator`)

| | |
|---|---|
| Kind | Coordinator. Main session of `/sai-plan`, or a subagent created by the `/sai-explore` Plan - Unattended route |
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

```mermaid
flowchart TD
    IN["Invocation: arguments_value"] --> M{"First task line is<br/>--report-dir &lt;path&gt;?"}
    M -->|no| STD["🔗 Standalone /sai-plan<br/>(main session, may ask the user)"]
    M -->|yes| SUB
    subgraph SM["coordinator.md › § Subagent mode"]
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

```mermaid
flowchart TD
    subgraph ST["coordinator.md › § Start"]
        S1["1. Drop --fast-track / --supervised<br/>reject --overview-lang · keep --publish"]
        S1 --> S2{"2. Exactly one https URL?"}
        S2 -.->|yes| II[["issue-import.md<br/>imports a Ready-to-propose issue as a document"]]
        S2 -->|no| S3
        II --> S3{"3. What does openspec/changes/{name}/ hold?"}
        S3 -->|"proposal + specs, or skip_specs"| DONE1["Spec segment counts as done"]
        S3 -->|"nothing + document"| RUN1["Spec segment runs"]
        S3 -->|"nothing + name / partial"| STOP["Cannot start … (end, nothing written)"]
        DONE1 & RUN1 --> S4[("4. Open the run<br/>plan-{name}, run dir, base.txt")]
        S4 --> S5["5. Start-up questions<br/>(standalone URL path only)"]
    end
    S5 --> ER
    subgraph ANS["coordinator.md"]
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

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md › § Segments"]
        G1{"1. Spec segment runs?"}
        G1 -.->|yes| SPEC[["🔗 spec/coordinator.md"]]
        G1 -->|counted as done| G2
        SPEC --> G2["2. Design segment"]
        G2 -.-> DES[["🔗 design/coordinator.md"]]
        DES --> G3["3. Plan stage"]
    end
    G3 --> T1
    subgraph PS["coordinator.md › § Plan stage: one temporary commit and one expert review"]
        T1["1. Temporary commit T1<br/>docs(plan): temporary commit of the plan"]
        T1 --> X{"2. Expert review of the whole plan<br/>answer auto / ask?"}
        X -->|no| V
        X -->|yes| XR["🔗 sai-adversarial-expert-review-worker<br/>mutations mode over the plan paths"]
        XR --> REL["Changes → design worker: accept / reject"]
        REL --> RND{"round < 3 and<br/>rejected changes?"}
        RND -->|yes| XR
        RND -->|no| OOP["¶ Out-of-path check<br/>undo changes outside the plan paths"]
        OOP --> T2["3. Temporary commit T2<br/>(only if the expert changed files)"]
        T2 --> V>"4. Final verification<br/>openspec validate · check-delta-headers ·<br/>scenario-coverage · plan tests red by assertion"]
        V -->|fails| STOPV["6. Stop on a failed verification<br/>temporary commits stay"]
        V -->|passes| FC["5. Final commit<br/>reset --soft base → docs(plan): add the plan for {name}"]
    end
    FC --> CL
    subgraph CLOSE["coordinator.md › § Close"]
        CL["¶ Telemetry"] --> BH["¶ Build hint<br/>/sai-build {name} {build_publish}"]
        BH --> PUB{"¶ Publication<br/>answer = yes?"}
        PUB -.->|yes| PP[["🔗 plan/publication.md → to-pr § 5 (draft)"]]
        PUB -->|no| LINE["Closing line: Plan done in openspec/changes/{name}/ …"]
        PP --> LINE
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class SPEC,DES,X,CL,PP lazy
```

Segments exchange only the artifacts on disk. The spec worker is disposed when
its segment closes; the design worker and the plan RED live until the plan stage
closes, because the expert's feedback goes to the design worker.

> **Links:** [spec segment](plan-spec-segment.md) ·
> [design segment](plan-design-segment.md) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [budget-executor](../workers/budget-executor.md) (final verification) ·
> [to-pr](../skills/to-pr.md)

## 4. Subagent exchange with `/sai-explore`

```mermaid
sequenceDiagram
    participant E as /sai-explore (route)
    participant P as sai-plan-coordinator
    participant S as spec segment
    participant D as design segment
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

```text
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
    ? sai/orchestration/workers/bindings/adversarial-expert-review-worker.md  (2.8k)
      ? sai/policies/worker-lifecycle.md  (17.1k)
      ? sai/policies/opencode-dispatch.md  (6.8k)
    ? sai/policies/stage-machine-documents.md  (10.0k)
  ? sai/commands/spec/coordinator.md  (9.0k)
  ? sai/commands/design/coordinator.md  (15.6k)
  ? sai/policies/change-telemetry.md  (15.9k)
  ? sai/commands/plan/publication.md  (5.0k)
```

The segment cards' own trees are on their pages.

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
| `/sai-build` (build hint target) | *(not yet diagrammed)* |

# `/sai-plan` coordinator

| | |
|---|---|
| Kind | Coordinator. Main session of `/sai-plan` |
| Size | Always loaded: 109.9k; with every on-demand file: 253.1k. |
| Card | `sai/commands/plan/coordinator.md` |
| Satellites | `cycle.md`, `issue-import.md`, `publication.md`, `worker-common.md` (same folder) |
| Segments | [spec segment](plan-spec-segment.md) → [design segment](plan-design-segment.md), both on the [plan segment cycle](plan-cycle.md) |
| State machine | `plan-run@1`, session key `plan-{name}` |
| Command page | [commands/sai-plan.md](../commands/sai-plan.md) (wrapper, standalone questions) |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Turns the input of one invocation (a change document, an issue URL, or a change
name, each with optional feedback) into the full plan of a change with no human
in the loop, always on one path: `proposal.md` and `specs/` (spec segment), then `design.md`, `tasks.md`,
the interface stubs and the failing plan tests (design segment). The plan stage
then reviews the whole plan once and squashes it into one local commit. A human
is needed only for force majeure.

## 1. Modes

**Prompts:** Always loaded: 22.1k; with every on-demand file: 22.1k.

```mermaid
flowchart TD
    subgraph SM["coordinator.md (22.1k)"]
        IN["Invocation: arguments_value"] --> STD["🔗 Standalone /sai-plan<br/>(main session, may ask the user)"]
        STD --> START[["🔗 § Start (section 2)"]]
    end
```

> **Links:** standalone [`/sai-plan`](../commands/sai-plan.md) ·
> hand-off caller [`/sai-explore`](../commands/sai-explore.md#6-plan-hand-off) ·
> [section 2](#2-start-and-answers)

## 2. Start and answers

**Prompts:** Always loaded: 22.1k; with every on-demand file: 25.9k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (22.1k) › § Start"]
        CL0["¶ Chat language"]
        CL0 --> S1["1. Separate the input<br/>document · primary input · options · feedback"]
        S1 --> S2>"2. Classify it<br/>invocation.js plan"]
        S2 -->|"ok: false"| STOP["message (end, nothing written)"]
        S2 -.->|"form: url"| II[["3. issue-import.md (3.8k)<br/>imports a Ready-to-propose issue as a document"]]
        S2 -->|"pasted · reference · name"| S4
        II --> S4["4. The run's input<br/>change name + document? + feedback? + existing artifacts"]
        S4 --> S5O[("5. Open the run<br/>plan-{name}, run dir, base.txt, research dir, feedback.md")]
        S5O --> S5["6. Start-up questions<br/>(standalone URL path only)"]
    end
    S5 --> ER
    subgraph ANS["coordinator.md (22.1k)"]
        ER{"§ Expert agent answer<br/>expert value → recorded → expert.plan → ask"}
        ER --> PA{"§ Publication answer<br/>publish value → recorded → pr.publishAfterRun → ¶ The question"}
        PA --> REC[("plan-run@1 kind=publication")]
    end
    REC --> SEG[["🔗 § Segments (section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class II,ER lazy
```

and nothing is asked.

> **Links:** [from-backlog](../skills/from-backlog.md) (the URL import reuses its
> provider registry) · [to-backlog](../skills/to-backlog.md) (`issue-import.md`
> assignment, tool only) ·
> [section 3](#3-segments-and-plan-stage)

## 3. Segments and plan stage

**Prompts:** Always loaded: 22.1k; with every on-demand file: 49.3k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (22.1k) › § Segments"]
        G1["1. Spec segment<br/>(every invocation; feedback.md to the worker)"]
        G1 -.-> SPEC[["🔗 spec/coordinator.md (7.6k)"]]
        SPEC -->|completed| G2["2. Design segment<br/>(the same feedback.md)"]
        SPEC -->|"failed, stopped, blocked"| SEND["Print its report, no closing line,<br/>no design segment"]
        G2 -.-> DES[["🔗 design/coordinator.md (14.7k)"]]
        DES --> G3["3. Plan stage"]
    end
    G3 --> T1
    subgraph PS["coordinator.md (22.1k) › § Plan stage: one temporary commit and one expert agent"]
        T1["1. Temporary commit T1<br/>docs(plan): temporary commit of the plan"]
        T1 --> X{"2. Expert agent of the whole plan<br/>answer auto / ask?"}
        X -->|no| V
        X -->|yes| XR["🔗 sai-expert-worker<br/>mutations mode over the plan paths"]
        XR --> OOP["¶ Out-of-path check (after every pass)<br/>undo changes outside the plan paths"]
        OOP --> REL["Changes → design worker: accept / reject"]
        REL --> RND{"round < 3 and<br/>rejected changes?"}
        RND -->|yes| XR
        RND -->|no| AQ(["Under ask, a disagreement left:<br/>keep or revert the expert's final corrections"])
        AQ --> T2["3. Temporary commit T2<br/>(only if the expert changed files)"]
        T2 --> V>"4. Final verification<br/>openspec validate · check-delta-headers ·<br/>scenario-coverage · plan tests red by assertion"]
        V -->|"fails, answer no"| STOPV["6. Stop on a failed verification<br/>temporary commits stay"]
        V -->|"fails, auto or ask"| VX["🔗 Expert correction, ≤ 3 rounds<br/>sai-expert-worker · out-of-path check<br/>· test changes relayed to the design worker"]
        VX -->|"passes"| FC
        VX -->|"fails after the last round"| STOPV
        V -->|passes| FC["5. Final commit<br/>reset --soft base → docs(plan): add the plan for {name}"]
    end
    FC --> CL
    subgraph CLOSE["coordinator.md (22.1k) › § Close"]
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

Segments exchange only the artifacts on disk; both receive the same original
feedback, and each worker applies what concerns its own artifacts. The spec worker is disposed when
its segment closes; the design worker and the plan RED live until the plan stage
closes, because the expert's feedback goes to the design worker.

> **Links:** [spec segment](plan-spec-segment.md) ·
> [design segment](plan-design-segment.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](../commands/sai-build.md) (build hint)

## 4. Standalone segments

**Prompts:** Always loaded: 44.3k; with every on-demand file: 44.3k.

```mermaid
sequenceDiagram
    participant P as sai-plan (main session)<br/>plan/coordinator.md (22.1k)
    participant S as spec segment<br/>spec/coordinator.md (7.6k)
    participant D as design segment<br/>design/coordinator.md (14.7k)
    P->>S: run (sai-1-spec-proposal-worker)
    S-->>P: artifacts on disk
    P->>D: run (sai-2-design-worker, sai-2-red-worker)
    D-->>P: artifacts on disk
    P->>P: plan stage, telemetry, publication
    P-->>P: closing line
```

## Load tree

Root: `sai/commands/plan/coordinator.md`, installed as `sai/commands/plan/coordinator.md`. Always loaded: 109.9k; with every on-demand file: 253.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 29 nodes, 23 conditional, 3 skills, 0 unresolved, 253.1k chars
sai/commands/plan/coordinator.md  (22.1k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (24.8k)
  sai/commands/plan/cycle.md  (19.9k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
  sai/policies/chat-language.md  (3.0k)
  ? sai/commands/plan/issue-import.md  (3.8k)
    ? sai/policies/backlog-implementation-start.md  (11.5k)
  ? sai/policies/expert.md  (10.5k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
      ? sai/policies/worker-lifecycle.md  (17.1k)
      ? sai/policies/opencode-dispatch.md  (6.7k)
  ? sai/commands/spec/coordinator.md  (7.6k)
    ? sai/policies/remember.md  (2.8k)
      ? [skill] token-efficient-languages
    ? [skill] safe-operations
    ? [skill] budget
    ? sai/policies/stage-machine-steps.md  (3.6k)
      ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/issue-format.md  (17.9k)
      ? sai/policies/tool-results.md  (3.0k)
      ? sai/policies/block-hygiene-judgment.md  (3.4k)
        ? sai/policies/stage-machine-documents.md  (4.3k)
    ? sai/orchestration/workers/bindings/spec-worker.md  (2.6k)
  ? sai/commands/design/coordinator.md  (14.7k)
    ? sai/orchestration/workers/bindings/design-worker.md  (2.6k)
    ? sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
  ? sai/policies/change-telemetry.md  (15.0k)
  ? sai/commands/plan/publication.md  (5.0k)
```

```mermaid
flowchart LR
    N0["commands/plan/coordinator.md (22.1k)<br/>plan card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/cache-warming.md (24.8k)<br/>prompt-cache warming"]
        N5["🔗 commands/plan/cycle.md (19.9k)<br/>segment cycle"]
        N6["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N7["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N8["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N9["commands/plan/issue-import.md (3.8k)<br/>issue URL import"]
        N10["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N11["policies/expert.md (10.5k)<br/>expert checkpoint"]
        N12["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N13["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N14["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N15["🔗 commands/spec/coordinator.md (7.6k)<br/>spec segment"]
        N16["policies/remember.md (2.8k)<br/>standing session rules"]
        N17["🔗 token-efficient-languages skill"]
        N18["🔗 safe-operations skill"]
        N19["🔗 budget skill"]
        N20["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N21["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N22["policies/issue-format.md (17.9k)<br/>change document format"]
        N23["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N24["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N25["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N26["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N27["🔗 commands/design/coordinator.md (14.7k)<br/>design segment"]
        N28["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N29["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
        N30["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N31["commands/plan/publication.md (5.0k)<br/>draft PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N5 --> N7
    N0 --> N8
    N0 -.->|"request is one https URL"| N9
    N9 -.->|"assign or replace answer"| N10
    N0 -.->|"expert agent answer, plan stage"| N11
    N11 --> N12
    N12 --> N13
    N12 -.->|"route query answers opencode"| N14
    N0 -.->|"spec segment runs"| N15
    N15 --> N16
    N16 --> N17
    N15 --> N18
    N15 --> N19
    N15 --> N20
    N20 --> N21
    N15 --> N22
    N22 -.->|"before reading a tool result"| N23
    N22 -.->|"on demand"| N24
    N24 -.->|"document registration, amendment, or export"| N25
    N15 --> N26
    N0 -.->|"design segment starts"| N27
    N27 --> N28
    N27 --> N29
    N0 -.->|"close"| N30
    N0 -.->|"answer yes, both segments done"| N31
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31 lazy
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
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-plan` (standalone command) | [commands/sai-plan.md](../commands/sai-plan.md) |
| `/sai-explore` (Plan hand-off) | [commands/sai-explore.md](../commands/sai-explore.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](plan-cycle.md) |
| Spec segment | [coordinators/plan-spec-segment.md](plan-spec-segment.md) |
| Design segment | [coordinators/plan-design-segment.md](plan-design-segment.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `sai-2-design-worker` | [workers/sai-2-design-worker.md](../workers/sai-2-design-worker.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| from-backlog, to-backlog, to-pr | [from-backlog](../skills/from-backlog.md) · [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) |
| new-change-branch (`issue-import.md` start-up questions) | [skills/new-change-branch.md](../skills/new-change-branch.md) |
| `/sai-build` (build hint target) | [commands/sai-build.md](../commands/sai-build.md) |

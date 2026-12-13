# `/sai-plan` coordinator

| | |
|---|---|
| Kind | Coordinator. Main session of `/sai-plan` |
| Size | Always loaded: 103.6k; with every on-demand file: 248.2k. |
| Card | `sai/commands/plan/coordinator.md` |
| Satellites | `cycle.md`, `issue-import.md`, `publication.md`, `worker-common.md` (same folder) |
| Segments | [spec segment](plan-spec-segment.md) → [design segment](plan-design-segment.md), both on the [plan segment cycle](plan-cycle.md) |
| State machine | `plan-run@1`, session key `plan-{name}` |
| Command page | [commands/sai-plan.md](../commands/sai-plan.md) (wrapper, start-up questions) |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Turns the input of one invocation (a change document, an issue URL, or a change
name) into the full plan on one path: `proposal.md` and `specs/` (spec segment), then `design.md`, `tasks.md`,
the interface stubs and the failing plan tests (design segment). The plan stage
then reviews the whole plan and squashes it into one local commit. The user can
answer start-up questions, resolve escalations, or reconcile expert corrections
in `ask` mode.

## 1. Entry

**Prompts:** Always loaded: 18.7k; with every on-demand file: 18.7k.

```mermaid
flowchart TD
    subgraph SM["coordinator.md (18.7k)"]
        IN["Invocation: arguments_value"] --> STD["🔗 /sai-plan<br/>(main session, may ask the user)"]
        STD --> START[["🔗 § Start (section 2)"]]
    end
```

> **Links:** standalone [`/sai-plan`](../commands/sai-plan.md) ·
> hand-off caller [`/sai-explore`](../commands/sai-explore.md#6-plan-hand-off) ·
> [section 2](#2-start-and-answers)

## 2. Start and answers

**Prompts:** Always loaded: 35.7k; with every on-demand file: 59.8k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (18.7k) › § Start"]
        CL0["¶ Chat language"]
        CL0 --> S1["1. Separate the input<br/>document · primary input · options · feedback"]
        S1 --> S2>"2. Classify it<br/>invocation.js plan"]
        S2 -->|"ok: false"| STOP["message (end, nothing written)"]
        S2 -.->|"form: url"| II[["3. issue-import.md (3.4k)<br/>imports a Ready-to-propose issue as a document"]]
        S2 -->|"pasted · reference · name"| S4
        II --> S4["4. The run's input<br/>change name + document? + feedback? + existing artifacts"]
        S4 --> S5O[["🔗 5. Open the run<br/>plan-open via plan/cycle.md (17.0k)"]]
        S5O -->|"opening fails"| OPENSTOP["Report the cause and stop"]
        S5O -->|"fresh / recovered"| FB["Replace or remove feedback.md"]
        FB --> S5{"6. Start-up questions<br/>fresh URL origin?"}
        S5 -->|yes| URLQ["issue-import.md (3.4k) § Start-up questions"]
    end
    S5 -->|no| VALID
    URLQ --> VALID
    VALID[["🔗 spec/coordinator.md (7.2k) Start<br/>document validation before dispatch"]]
    VALID -->|"accepted / no document"| ER
    VALID -->|refused| VSTOP["Stop before questions about publication"]
    subgraph ANS["coordinator.md (18.7k)"]
        ER["§ Expert agent answer<br/>expert.md (10.5k) § The answer"]
        ER -.-> PA[["🔗 § Publication answer<br/>publication-answer.md (3.0k) § Resolve the answer"]]
        PA --> REC[("Record a resolved answer in plan-run@1")]
    end
    REC --> SEG[["🔗 § Segments (section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class II,URLQ,VALID,ER,PA lazy
```

> **Links:** [from-backlog](../skills/from-backlog.md) (the URL import reuses its
> provider registry) · [to-backlog](../skills/to-backlog.md) (`issue-import.md`
> assignment, tool only) ·
> [plan segment cycle](plan-cycle.md) · [spec segment](plan-spec-segment.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [section 3](#3-segments-and-plan-stage)

## 3. Segments and plan stage

**Prompts:** Always loaded: 21.7k; with every on-demand file: 47.8k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (18.7k) › § Segments"]
        G1["1. Spec segment<br/>(every invocation; feedback.md to the worker)"]
        G1 -.-> SPEC[["🔗 spec/coordinator.md (7.2k)"]]
        SPEC -->|completed| G2["2. Design segment<br/>(the same feedback.md)"]
        SPEC -->|"failed, stopped, blocked"| SEND["Print its report, no closing line,<br/>no design segment"]
        G2 -.-> DES[["🔗 design/coordinator.md (14.2k)"]]
        DES --> G3["3. Plan stage"]
    end
    G3 --> T1
    subgraph PS["coordinator.md (18.7k) › § Plan stage: one temporary commit and one expert agent"]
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
    subgraph CLOSE["coordinator.md (18.7k) › § Close"]
        CL["¶ Telemetry"] --> BH["🔗 ¶ Build hint<br/>/sai-build {name} {build_publish}"]
        BH --> PUB{"🔗 ¶ Publication<br/>publication-answer.md (3.0k) § Hold the authorization"}
        PUB -.->|authorized| PP[["🔗 plan/publication.md (4.7k) → to-pr § 5 (draft)"]]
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
> [publication answer](../shared/publication-answer.md) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](../commands/sai-build.md) (build hint)

## 4. Session ownership

**Prompts:** Always loaded: 57.1k; with every on-demand file: 57.1k.

```mermaid
sequenceDiagram
    participant P as sai-plan (main session)<br/>plan/coordinator.md (18.7k)
    participant R as Run opening<br/>plan/cycle.md (17.0k)
    participant S as spec segment<br/>spec/coordinator.md (7.2k)
    participant D as design segment<br/>design/coordinator.md (14.2k)
    P->>R: plan-open plan-{name}
    R-->>P: fresh or recovered run
    P->>S: run (sai-1-spec-proposal-worker)
    S-->>P: artifacts on disk
    P->>D: run (sai-2-design-worker, sai-2-red-worker)
    D-->>P: artifacts on disk
    P->>P: plan stage, telemetry, publication
    P->>P: close plan-{name}
```

> **Links:** [plan segment cycle](plan-cycle.md) ·
> [spec segment](plan-spec-segment.md) · [design segment](plan-design-segment.md)

## Load tree

Root: `sai/commands/plan/coordinator.md`, installed as `sai/commands/plan/coordinator.md`. Always loaded: 103.6k; with every on-demand file: 248.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 30 nodes, 24 conditional, 3 skills, 0 unresolved, 248.2k chars
sai/commands/plan/coordinator.md  (18.7k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (24.8k)
  sai/commands/plan/cycle.md  (17.0k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
  sai/policies/chat-language.md  (3.0k)
  ? sai/commands/plan/issue-import.md  (3.4k)
    ? sai/policies/backlog-implementation-start.md  (11.5k)
    ? [skill] safe-operations
  ? sai/policies/expert.md  (10.5k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
      ? sai/policies/worker-lifecycle.md  (17.1k)
      ? sai/policies/opencode-dispatch.md  (6.7k)
  ? sai/policies/publication-answer.md  (3.0k)
  ? sai/commands/spec/coordinator.md  (7.2k)
    ? sai/policies/remember.md  (2.8k)
      ? [skill] token-efficient-languages
    ? [skill] budget
    ? sai/policies/stage-machine-steps.md  (3.6k)
      ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/issue-format.md  (17.9k)
      ? sai/policies/tool-results.md  (3.0k)
      ? sai/policies/block-hygiene-judgment.md  (3.4k)
        ? sai/policies/stage-machine-documents.md  (4.3k)
    ? sai/orchestration/workers/bindings/spec-worker.md  (2.6k)
  ? sai/commands/design/coordinator.md  (14.2k)
    ? sai/orchestration/workers/bindings/design-worker.md  (2.6k)
    ? sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
  ? sai/policies/change-telemetry.md  (15.0k)
  ? sai/commands/plan/publication.md  (4.7k)
```

```mermaid
flowchart LR
    N0["commands/plan/coordinator.md (18.7k)<br/>plan card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/cache-warming.md (24.8k)<br/>prompt-cache warming"]
        N5["🔗 commands/plan/cycle.md (17.0k)<br/>segment cycle"]
        N6["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N7["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N8["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N9["commands/plan/issue-import.md (3.4k)<br/>issue URL import"]
        N10["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N11["🔗 safe-operations skill"]
        N12["policies/expert.md (10.5k)<br/>expert checkpoint"]
        N13["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N14["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N15["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N16["🔗 policies/publication-answer.md (3.0k)<br/>publication choice and target authorization"]
        N17["🔗 commands/spec/coordinator.md (7.2k)<br/>spec segment"]
        N18["policies/remember.md (2.8k)<br/>standing session rules"]
        N19["🔗 token-efficient-languages skill"]
        N20["🔗 budget skill"]
        N21["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N22["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N23["policies/issue-format.md (17.9k)<br/>change document format"]
        N24["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N25["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N26["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N27["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N28["🔗 commands/design/coordinator.md (14.2k)<br/>design segment"]
        N29["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N30["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
        N31["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N32["commands/plan/publication.md (4.7k)<br/>draft PR publication"]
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
    N9 -.->|"yes to assignment or replacement"| N10
    N9 -.->|"on demand"| N11
    N0 -.->|"expert agent answer, plan stage"| N12
    N12 --> N13
    N13 --> N14
    N13 -.->|"route query answers opencode"| N15
    N0 -.->|"before resolving the publication answer"| N16
    N0 -.->|"spec segment runs"| N17
    N17 --> N18
    N18 --> N19
    N17 --> N20
    N17 --> N21
    N21 --> N22
    N17 --> N23
    N23 -.->|"before reading a tool result"| N24
    N23 -.->|"on demand"| N25
    N25 -.->|"document registration, amendment, or export"| N26
    N17 --> N27
    N0 -.->|"design segment starts"| N28
    N28 --> N29
    N28 --> N30
    N0 -.->|"close"| N31
    N0 -.->|"answer yes, both segments done"| N32
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](plan-cycle.md) ·
> [plan-design-segment](plan-design-segment.md) ·
> [plan-spec-segment](plan-spec-segment.md) ·
> [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
> [publication-answer](../shared/publication-answer.md) ·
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
| Publication answer | [shared/publication-answer.md](../shared/publication-answer.md) |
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

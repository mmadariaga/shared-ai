# `/sai-plan` coordinator

| | |
|---|---|
| Kind | Coordinator. Main session of `/sai-plan` |
| Size | Always loaded: 89.3k; with every on-demand file: 236.8k. |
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

**Prompts:** Always loaded: 7.0k; with every on-demand file: 7.0k.

```mermaid
flowchart TD
    subgraph SM["coordinator.md (7.0k)"]
        IN["Invocation: arguments_value"] --> STD["🔗 /sai-plan<br/>(main session, may ask the user)"]
        STD --> START[["🔗 § Start (section 2)"]]
    end
```

> **Links:** standalone [`/sai-plan`](../commands/sai-plan.md) ·
> hand-off caller [`/sai-explore`](../commands/sai-explore.md#6-plan-hand-off) ·
> [section 2](#2-start-and-answers)

## 2. Start and answers

**Prompts:** Always loaded: 21.2k; with every on-demand file: 43.7k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (7.0k) › § Start"]
        CL0["¶ Chat language"]
        CL0 --> S1["1. Separate the input<br/>document · primary input · options · feedback"]
        S1 --> S2>"2. Classify it<br/>invocation.js plan"]
        S2 -->|"ok: false"| STOP["message (end, nothing written)"]
        S2 -.->|"form: url"| II[["3. issue-import.md (2.9k)<br/>imports a Ready-to-propose issue as a document"]]
        S2 -->|"pasted · reference · name"| S4
        II --> S4["4. The run's input<br/>change name + document? + feedback? + existing artifacts"]
        S4 --> S5O[["🔗 5. Open the run<br/>plan-open via plan/cycle.md (14.1k)"]]
        S5O -->|"opening fails"| OPENSTOP["Report the cause and stop"]
        S5O -->|"fresh / recovered"| FB["Replace or remove feedback.md"]
        FB --> S5{"6. Start-up questions<br/>fresh URL origin?"}
        S5 -->|yes| URLQ["issue-import.md (2.9k) § Start-up questions"]
    end
    S5 -->|no| VALID
    URLQ --> VALID
    VALID[["🔗 spec/coordinator.md (6.3k) Start<br/>document validation before dispatch"]]
    VALID -->|"accepted / no document"| ER
    VALID -->|refused| VSTOP["Stop before questions about publication"]
    subgraph ANS["coordinator.md (7.0k)"]
        ER["§ Expert agent answer<br/>use the expert at the end? no / auto / ask<br/>expert.md (10.3k) § The answer"]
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

**Prompts:** Always loaded: 7.0k; with every on-demand file: 32.4k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (7.0k) › § Segments"]
        G1["1. Spec segment<br/>(every invocation; feedback.md to the worker)"]
        G1 -.-> SPEC[["🔗 spec/coordinator.md (6.3k)"]]
        SPEC -->|completed| G2["2. Design segment<br/>(the same feedback.md)"]
        SPEC -->|"failed, stopped, blocked"| SEND["Close without Design or publication"]
        G2 -.-> DES[["🔗 design/coordinator.md (10.3k)"]]
        DES -->|completed| G3["§ Plan stage"]
        DES -->|"failed, stopped, blocked"| SEND
    end
    G3 -.-> X
    subgraph PS["plan/stage.md (4.8k)"]
        X{"Expert enabled?"}
        X -->|"no: reuse Design's final proof"| FC
        X -->|yes| T1>"1. Checkpoint: T1 if needed"]
        T1 --> XR["🔗 2. Expert agent of the whole plan<br/>sai-expert-worker"]
        XR --> REL["3. Contrast and verify<br/>one Design review if changed, one expert reply if objected"]
        REL --> V>"Verify scope and final proof"]
        V -->|"fails, budget remains"| VX["🔗 Expert correction, ≤ 3 rounds<br/>sai-expert-worker · test changes relayed to Design"]
        VX --> V
        V -->|"fails after last round"| SEND
        V -->|"passes, ask with corrections"| AQ(["4. Reconcile the verified set<br/>Keep or revert, with recommendation"])
        V -->|"passes, no picker needed"| FC
        AQ -->|"keep"| FC
        AQ -->|"revert"| RV>"Undo by editing and reverify"]
        RV -->|passes| FC
        RV -->|fails| SEND
        AQ -->|unanswered| SEND
        FC>"5. Final commit: direct or consolidate owned temporaries"]
    end
    FC --> CL
    subgraph CLOSE["coordinator.md (7.0k) › § Close"]
        CL["Record eligible telemetry"] --> PUB{"¶ Publication<br/>Completed with held exact-target authorization?"}
        PUB -.->|authorized| PP[["🔗 plan/publication.md (4.0k) → to-pr § 5 (draft)"]]
        PUB -->|no| RC>"¶ Closing the run: plan-close"]
        PP --> RC
        RC --> LINE["🔗 One report; bare /sai-build hint only on success"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class SPEC,DES,CL,PP lazy
    style PS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR,REL,VX subagent
```

Segments share artifacts, verified research references and the original feedback.
Spec and plan RED close with their segments. Design closes after final proof
under `no`, or after its last expert-related continuation.

> **Links:** [spec segment](plan-spec-segment.md) ·
> [design segment](plan-design-segment.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](../commands/sai-build.md) (build hint)

## 4. Session ownership

**Prompts:** Always loaded: 37.7k; with every on-demand file: 37.7k.

```mermaid
sequenceDiagram
    participant P as sai-plan (main session)<br/>plan/coordinator.md (7.0k)
    participant R as Run opening<br/>plan/cycle.md (14.1k)
    participant S as spec segment<br/>spec/coordinator.md (6.3k)
    participant D as design segment<br/>design/coordinator.md (10.3k)
    P->>R: plan-open plan-{name}
    R-->>P: fresh or recovered run
    P->>S: run (sai-1-spec-proposal-worker)
    S-->>P: artifacts on disk
    P->>D: run Design with RED only for scenarios
    D-->>P: artifacts on disk
    P->>P: plan stage, telemetry, publication
    P->>P: plan-close by outcome and ownership
```

> **Links:** [plan segment cycle](plan-cycle.md) ·
> [spec segment](plan-spec-segment.md) · [design segment](plan-design-segment.md)

## Load tree

Root: `sai/commands/plan/coordinator.md`, installed as `sai/commands/plan/coordinator.md`. Always loaded: 89.3k; with every on-demand file: 236.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 32 nodes, 26 conditional, 3 skills, 0 unresolved, 236.8k chars
sai/commands/plan/coordinator.md  (7.0k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/cache-warming.md  (25.1k)
  sai/commands/plan/cycle.md  (14.1k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/commands/plan/validation.md  (4.4k)
  sai/policies/chat-language.md  (3.0k)
  ? sai/commands/plan/issue-import.md  (2.9k)
    ? sai/policies/backlog-implementation-start.md  (11.5k)
    ? [skill] safe-operations
  ? sai/policies/expert.md  (10.3k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
      ? sai/policies/worker-lifecycle.md  (17.0k)
      ? sai/policies/opencode-dispatch.md  (6.7k)
  ? sai/policies/publication-answer.md  (3.0k)
  ? sai/commands/spec/coordinator.md  (6.3k)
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
  ? sai/commands/design/coordinator.md  (10.3k)
    ? sai/orchestration/workers/bindings/design-worker.md  (2.6k)
    ? sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
  ? sai/commands/plan/stage.md  (4.8k)
  ? sai/policies/change-telemetry.md  (15.0k)
  ? sai/commands/plan/publication.md  (4.0k)
```

```mermaid
flowchart LR
    N0["commands/plan/coordinator.md (7.0k)<br/>plan card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/cache-warming.md (25.1k)<br/>prompt-cache warming"]
        N5["🔗 commands/plan/cycle.md (14.1k)<br/>segment cycle"]
        N6["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N7["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N9["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["commands/plan/validation.md (4.4k)<br/>validation ownership and proof"]
        N10["commands/plan/issue-import.md (2.9k)<br/>issue URL import"]
        N11["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N12["🔗 safe-operations skill"]
        N13["policies/expert.md (10.3k)<br/>expert checkpoint"]
        N14["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N15["policies/worker-lifecycle.md (17.0k)<br/>dispose workers and helpers"]
        N16["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N17["🔗 policies/publication-answer.md (3.0k)<br/>publication choice and target authorization"]
        N18["🔗 commands/spec/coordinator.md (6.3k)<br/>spec segment"]
        N19["policies/remember.md (2.8k)<br/>standing session rules"]
        N20["🔗 token-efficient-languages skill"]
        N21["🔗 budget skill"]
        N22["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N23["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N24["policies/issue-format.md (17.9k)<br/>change document format"]
        N25["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N26["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N27["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N28["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N29["🔗 commands/design/coordinator.md (10.3k)<br/>design segment"]
        N30["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N31["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
        N32["commands/plan/stage.md (4.8k)<br/>expert and final Plan commit"]
        N33["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N34["commands/plan/publication.md (4.0k)<br/>draft PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N5 --> N7
    N5 -.->|"prepare or accept Plan proof"| N8
    N0 --> N9
    N0 -.->|"request is one https URL"| N10
    N10 -.->|"yes to assignment or replacement"| N11
    N10 -.->|"on demand"| N12
    N0 -.->|"expert agent answer, plan stage"| N13
    N13 --> N14
    N14 --> N15
    N14 -.->|"route query answers opencode"| N16
    N0 -.->|"before resolving the publication answer"| N17
    N0 -.->|"spec segment runs"| N18
    N18 --> N19
    N19 --> N20
    N18 --> N21
    N18 --> N22
    N22 --> N23
    N18 --> N24
    N24 -.->|"before reading a tool result"| N25
    N24 -.->|"on demand"| N26
    N26 -.->|"document registration, amendment, or export"| N27
    N18 --> N28
    N0 -.->|"design segment starts"| N29
    N29 --> N30
    N29 --> N31
    N0 -.->|"both segments completed"| N32
    N0 -.->|"close"| N33
    N0 -.->|"answer yes, both segments done"| N34
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34 lazy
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

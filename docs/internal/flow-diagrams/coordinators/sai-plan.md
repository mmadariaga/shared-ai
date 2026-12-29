# `/sai-plan` coordinator

| | |
|---|---|
| Kind | Coordinator. Main session of `/sai-plan` |
| Size | Always loaded: 56.1k; with every on-demand file: 193.7k. |
| Card | `sai/commands/plan/coordinator.md` |
| Satellites | `cycle.md`, `issue-import.md`, `publication.md`, `worker-common.md` (same folder) |
| Segments | [spec segment](plan-spec-segment.md) → [design segment](plan-design-segment.md), both on the [plan segment cycle](plan-cycle.md) |
| State machine | `plan-run@1`, session key `plan-{name}` |
| Command page | [commands/sai-plan.md](../commands/sai-plan.md) (wrapper, start-up questions) |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Turns the input of one invocation (a change document, an issue URL, or a change
name) into the full plan on one path: `proposal.md` and `specs/` (spec segment), then `design.md`, the interface stubs, the failing plan tests, and `tasks.md`
(design segment). The plan stage
then reviews the whole plan and squashes it into one local commit. The user can
answer start-up questions, resolve escalations, or reconcile expert corrections
in `ask` mode.

## 1. Entry

**Prompts:** Always loaded: 8.5k; with every on-demand file: 8.5k.

```mermaid
flowchart TD
    subgraph SM["coordinator.md (8.5k)"]
        IN["Invocation: arguments_value"] --> STD["🔗 /sai-plan<br/>(main session, may ask the user)"]
        STD --> START[["🔗 § Start (section 2)"]]
    end
```

> **Links:** standalone [`/sai-plan`](../commands/sai-plan.md) ·
> hand-off caller [`/sai-explore`](../commands/sai-explore.md#6-hand-off) ·
> [section 2](#2-start-and-answers)

## 2. Start and answers

**Prompts:** Always loaded: 29.2k; with every on-demand file: 50.0k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (8.5k) › § Start"]
        CL0["¶ Chat language"]
        CL0 --> S1["1. Separate the input<br/>document · primary input · options · feedback"]
        S1 --> S2>"2. Classify it<br/>invocation.js plan"]
        S2 -->|"ok: false"| STOP["message (end, nothing written)"]
        S2 -.->|"form: url"| II[["3. issue-import.md (3.6k)<br/>imports a Ready-to-propose issue as a document"]]
        S2 -->|"pasted · reference · name"| S4
        II --> S4["4. The run's input<br/>change name + document? + feedback? + existing artifacts"]
        S4 --> S5O[["🔗 5. Open the run<br/>plan-open via plan/cycle.md (10.8k)"]]
        S5O -->|"opening fails"| OPENSTOP["Report the cause and stop"]
        S5O -->|"fresh / recovered"| FB["Replace or remove feedback.md"]
    end
    FB --> ESC["Resolve any pending escalation separately"] --> VALID
    VALID[["🔗 spec/coordinator.md (5.5k) Start 1-3<br/>document validation before dispatch"]]
    VALID -->|"no document"| ROUND
    VALID -->|"accepted"| GATE{"Depends on / Blocked by:<br/>undelivered prerequisites?"}
    GATE -->|"unattended, stop or dismissal"| HALT["Report blockers and stop"]
    GATE -->|"none or Continue"| ROUND
    VALID -->|refused| VSTOP["Stop before any question"]
    subgraph ANS["coordinator.md (8.5k)"]
        ROUND(["6. § Start round: start-round.md (8.4k), one round"])
        ROUND --> ER["§ Expert agent answer<br/>use the expert at the end? no / auto / ask<br/>expert.md (10.0k) § The answer"]
        ROUND -.-> PA[["🔗 § Publication answer<br/>publication-answer.md (3.4k) · display context first, bind after the branch step"]]
        ER & PA --> REC[("Record a resolved answer in plan-run@1")]
    end
    REC --> SEG[["🔗 § Segments (section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class II,VALID,ROUND,PA lazy
```

> **Links:** [from-backlog](../skills/from-backlog.md) (the URL import reuses its
> provider registry) · [to-backlog](../skills/to-backlog.md) (`issue-import.md`
> assignment, tool only) ·
> [plan segment cycle](plan-cycle.md) · [spec segment](plan-spec-segment.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [section 3](#3-segments-and-plan-stage)

## 3. Segments and plan stage

**Prompts:** Always loaded: 8.5k; with every on-demand file: 38.7k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (8.5k) › § Segments"]
        G1["1. Spec segment<br/>(every invocation; feedback.md to the worker)"]
        G1 -.-> SPEC[["🔗 spec/coordinator.md (5.5k)"]]
        SPEC -->|completed| G2["2. Design segment<br/>(the same feedback.md)"]
        SPEC -->|"failed, stopped, blocked"| SEND["Close without Design or publication"]
        G2 -.-> DES[["🔗 design/coordinator.md (16.0k)"]]
        DES -->|completed| G3["§ Plan stage"]
        DES -->|"failed, stopped, blocked"| SEND
    end
    G3 -.-> X
    subgraph PS["plan/stage.md (4.6k)"]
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
        FC>"5. Final commit: direct or consolidate owned temporaries<br/>(finalize adds the root SAI_LEARNINGS.md when pending)"]
    end
    FC --> CL
    SEND --> CL
    subgraph CLOSE["coordinator.md (8.5k) › § Close"]
        CL["Telemetry with the run's outcome"] --> PUB{"¶ Publication<br/>Completed with held exact-target authorization?"}
        PUB -.->|authorized| PP[["🔗 plan/publication.md (3.0k) → to-pr unattended.md (1.3k) (draft)"]]
        PUB -->|no| RC>"¶ Closing the run: plan-close"]
        PP --> RC
        RC --> LINE["🔗 status then Next step; /sai-build ending in (--unattended) only on completion; end on state and action"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class SPEC,DES,CL,PP lazy
    style PS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR,REL,VX subagent
```

Segments share artifacts, verified research references and the original feedback.
Spec and plan RED close with their segments. Design-lite closes on verified
delivery. Expert contrast uses a fresh design worker. `plan/validation.md`
supplies the expert and contrast brief templates; the segment templates
live in `plan/cycle.md` and `design/coordinator.md`.

> **Links:** [spec segment](plan-spec-segment.md) ·
> [design segment](plan-design-segment.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](../commands/sai-build.md) (build hint)

## 4. Session ownership

**Prompts:** Always loaded: 40.7k; with every on-demand file: 40.7k.

```mermaid
sequenceDiagram
    participant P as sai-plan (main session)<br/>plan/coordinator.md (8.5k)
    participant R as Run opening<br/>plan/cycle.md (10.8k)
    participant S as spec segment<br/>spec/coordinator.md (5.5k)
    participant D as design segment<br/>design/coordinator.md (16.0k)
    P->>R: plan-open plan-{name}
    R-->>P: fresh or recovered run
    P->>S: run (sai-1-spec-proposal-worker)
    S-->>P: artifacts on disk
    P->>D: run design-lite, then RED for every plan
    D-->>P: artifacts on disk
    P->>P: plan stage, telemetry, publication
    P->>P: plan-close by outcome and ownership
```

> **Links:** [plan segment cycle](plan-cycle.md) ·
> [spec segment](plan-spec-segment.md) · [design segment](plan-design-segment.md)

## Load tree

Root: `sai/commands/plan/coordinator.md`, installed as `sai/commands/plan/coordinator.md`. Always loaded: 56.1k; with every on-demand file: 193.7k.

Raw `fetch.js` output:

```text
graph: 1 entries, 37 nodes, 30 conditional, 3 skills, 0 unresolved, 193.4k chars
sai/commands/plan/coordinator.md  (8.5k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/tool-resolution.md  (7.8k)
    sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/tool-source.md  (1.6k)
  sai/commands/plan/cycle.md  (10.8k)
    sai/policies/obstacle-escalation.md  (6.4k)
    ? sai/commands/plan/validation.md  (6.0k)
  sai/policies/chat-language.md  (3.1k)
  sai/policies/start-round.md  (8.4k)
    sai/policies/question-rounds.md  (2.4k)
  ? sai/policies/unattended-run.md  (2.4k)
  ? sai/commands/plan/issue-import.md  (3.6k)
    ? [skill] safe-operations
  ? sai/policies/blocked-by.md  (3.4k)
  ? sai/policies/expert.md  (10.0k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
      ? sai/policies/subagent-coordinator.md  (10.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
  ? sai/policies/publication-answer.md  (3.4k)
  ? sai/commands/spec/coordinator.md  (5.5k)
    ? sai/policies/remember.md  (2.8k)
      ? [skill] token-efficient-languages
    ? [skill] budget
    ? sai/policies/issue-format.md  (11.7k)
      ? sai/policies/tool-results.md  (3.2k)
      ? sai/policies/change-document-format.md  (9.6k)
        ? sai/policies/block-hygiene-judgment.md  (3.4k)
          ? sai/policies/stage-machine-documents.md  (4.5k)
    ? sai/orchestration/workers/bindings/spec-worker.md  (1.8k)
  ? sai/commands/design/coordinator.md  (16.0k)
    ? sai/orchestration/workers/bindings/design-worker.md  (1.8k)
    ? sai/orchestration/workers/bindings/design-red-worker.md  (1.8k)
    ? sai/policies/context-rotation.md  (3.9k)
  ? sai/commands/plan/stage.md  (4.6k)
  ? sai/policies/change-telemetry.md  (3.8k)
  ? sai/commands/plan/publication.md  (3.0k)
  ? sai/policies/implementation-closing-report.md  (4.8k)
```

```mermaid
flowchart LR
    N0["commands/plan/coordinator.md (8.5k)<br/>plan card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/tool-source.md (1.6k)"]
        N5["🔗 commands/plan/cycle.md (10.8k)<br/>segment cycle"]
        N6["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N8["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N9["policies/start-round.md (8.4k)<br/>one start-up question round"]
        N10["policies/question-rounds.md (2.4k)"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["commands/plan/validation.md (6.0k)<br/>validation ownership and proof"]
        N11["policies/unattended-run.md (2.4k)"]
        N12["commands/plan/issue-import.md (3.6k)<br/>issue URL import"]
        N13["🔗 safe-operations skill"]
        N14["policies/blocked-by.md (3.4k)"]
        N15["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N16["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N17["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N18["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N19["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N20["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N21["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N22["🔗 commands/spec/coordinator.md (5.5k)<br/>spec segment"]
        N23["policies/remember.md (2.8k)<br/>standing session rules"]
        N24["🔗 token-efficient-languages skill"]
        N25["🔗 budget skill"]
        N26["policies/issue-format.md (11.7k)<br/>backlog issue format"]
        N27["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N28["policies/change-document-format.md (9.6k)<br/>change document format"]
        N29["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N30["policies/stage-machine-documents.md (4.5k)<br/>document emit and export"]
        N31["🔗 orchestration/workers/bindings/spec-worker.md (1.8k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N32["🔗 commands/design/coordinator.md (16.0k)<br/>design segment"]
        N33["🔗 orchestration/workers/bindings/design-worker.md (1.8k)<br/>binding: creates sai-2-design-worker"]
        N34["🔗 orchestration/workers/bindings/design-red-worker.md (1.8k)<br/>binding: creates sai-2-red-worker"]
        N35["policies/context-rotation.md (3.9k)"]
        N36["commands/plan/stage.md (4.6k)<br/>expert and final Plan commit"]
        N37["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N38["commands/plan/publication.md (3.0k)<br/>draft PR publication"]
        N39["policies/implementation-closing-report.md (4.8k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N0 --> N5
    N5 --> N6
    N5 -.->|"prepare or accept Plan proof"| N7
    N0 --> N8
    N0 --> N9
    N9 --> N10
    N0 -.->|"on demand"| N11
    N0 -.->|"request is one https URL"| N12
    N12 -.->|"on demand"| N13
    N0 -.->|"on demand"| N14
    N0 -.->|"expert agent answer, plan stage"| N15
    N15 --> N16
    N16 --> N17
    N17 -.->|"progress report to a step machine"| N18
    N18 --> N19
    N16 -.->|"route query answers opencode"| N20
    N0 -.->|"when publication choice or target needs it"| N21
    N0 -.->|"spec segment runs"| N22
    N22 --> N23
    N23 --> N24
    N22 --> N25
    N22 --> N26
    N26 -.->|"before reading a tool result"| N27
    N26 -.->|"compose, amend, or verify a change document"| N28
    N28 -.->|"a check flags a line"| N29
    N29 -.->|"document registration, amendment, or export"| N30
    N22 --> N31
    N0 -.->|"design segment starts"| N32
    N32 --> N33
    N32 --> N34
    N32 --> N35
    N0 -.->|"both segments completed"| N36
    N0 -.->|"close"| N37
    N0 -.->|"answer yes, both segments done"| N38
    N0 -.->|"on demand"| N39
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](plan-cycle.md) ·
> [plan-design-segment](plan-design-segment.md) ·
> [plan-spec-segment](plan-spec-segment.md) ·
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

# `/sai-explore`

| | |
|---|---|
| Kind | Command (main session is the coordinator) |
| Size | Always loaded: 92.5k; with every on-demand file: 227.8k. |
| Wrappers | `commands/claude/sai-explore.md`, `commands/opencode/sai-explore.md` |
| Card | `sai/commands/explore/body.md` → `sai/commands/explore/instructions.md` |
| Steps | `sai/commands/explore/steps/*.md` |
| State machines | `explore-idea@1`, `explore-slice@1`, `direct-build-run@1` (`sai/policies/stage-machine*.md`) |
| User page | [`docs/commands/sai-explore.md`](../../../commands/sai-explore.md) |

## Role

A read-only thinking partner. The main session discusses an idea through four
stages, crystallizes it into one or more change documents stored in `sai-state`,
then lets the user pick a route: **Plan - Unattended** (a plan coordinator
subagent), **Direct Build - Unattended** (this session follows the Direct Build
coordinator card), or **Manual** (hand-off to `/sai-plan` in a new chat).
Discovery research is delegated to `budget-explorer`; the session itself only
reads `openspec/`, its fetched cards, and machine state.

Each box opens with the title of the part of the card that owns it, marked as
the [legend](../README.md#diagram-legend) says: `§` heading, `¶` bold-lead paragraph, `N.` numbered step. The enclosing frame names the file.

## 1. Load

**Prompts:** Always loaded: 32.6k; with every on-demand file: 56.1k.

From the wrapper to the load receipt. Runs on every invocation, and again as a
*recovery load* on a turn that finds no receipt.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-explore.md (0.9k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope:<br/>command_name, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]]
    F --> TA
    subgraph BODY["sai/commands/explore/body.md (9.6k)"]
        TA["<b>First step</b><br/>tool-access.md (4.2k): check capability profile"]
        TA --> PR>"<b>§ Prerequisite checks</b><br/>prereqs.js inline, never delegated"]
        PR -->|verdict: halt| HALT["<b>§ Load receipt › ¶ Prerequisite halt</b><br/>print failed_check literal, close"]
        PR -->|verdict: pass| BH["🔗 <b>§ Behaviors</b><br/>skills safe-operations, budget<br/>research → budget-explorer"]
        BH --> FT["<b>§ Fast-track token</b><br/>strip --fast-track"]
        FT --> OV{"<b>§ Retired overview option</b><br/>--overview-lang present?"}
        OV -->|yes| OVE["Validation error, stop"]
        OV -->|no| LI["<b>§ Load instructions (in order)</b><br/>instructions.md (13.1k), remember.md (2.8k), question-context.md (2.0k)"]
        LI --> SP[("sai-state spawn --key &lt;stable-key&gt;")]
        SP -->|fails| SF["<b>§ Load receipt › ¶ Spawn failure</b><br/>stop; next turn retries"]
        SP --> INV{"Invocation turn?"}
        INV -->|yes| HOW["Stop an earlier hand-off wait (discard its answers) ·<br/>dispose live workers of a parked Direct Build slice"]
        HOW --> RST[("reset explore-idea@1<br/>reset explore-slice@1<br/>reset direct-build-run@1")]
        INV -->|"no (recovery load)"| LANG
        RST --> LANG>"<b>Chat language</b><br/>project-settings.js get explore.chatPublicLanguage"]
        LANG --> URL{"<b>Issue URL import</b><br/>invocation turn and request = one https URL?"}
        URL -->|no| RUN["<b>§ Run</b><br/>handle the cleaned request"]
    end
    URL -.->|yes| D1
    subgraph IUI["steps/issue-url-import.md (3.6k)"]
        D1["<b>1. Directory</b><br/>transfer.js open"] --> D2["<b>2. Request</b><br/>request.json"]
        D2 --> D3>"<b>3. Import</b><br/>issue-import.js explore"]
        D3 --> D4{"<b>4. Outcome</b><br/>status"}
    end
    D4 -->|"not-issue"| RUN
    D4 -->|"detect-failed, tool error"| DF(["retry / continue without import"])
    DF -->|retry| D3
    DF -->|"continue without import"| RUN
    D4 -->|"read-failed"| RF(["retry / stop"])
    RF -->|retry| D3
    RF -->|stop| RFS["Exploration stays active, no candidate idea"]
    D4 -.->|imported| INTAKE[["🔗 steps/issue-intake.md (19.9k) (section 3)"]]
    INTAKE --> RUN
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class INTAKE lazy
    style IUI stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [from-backlog](../skills/from-backlog.md) (`issue-import.js` reuses its tool and
> provider registry; a deferred `/from-backlog <url>` runs after the receipt) ·
> issue intake → [section 3.2](#32-decisions-per-stage) ·
> [safe-operations](../skills/safe-operations.md) · [budget](../skills/budget.md) ·
> [budget-explorer](../workers/budget-explorer.md) (two-phase startup) ·
> [budget-executor](../workers/budget-executor.md) (`investigation-batch.md`) ·
> [section 3](#3-idea-stages-explore-idea1)

Load receipt (`body.md` § Load receipt) = the `verdict: pass` of `prereqs.js`
plus the id `sai-state spawn` returns, both after the latest `/sai-explore`
invocation. Messages that arrive during the load are acknowledged in one line
and handled after the receipt, in order. The full load is drawn in
[Load tree](#load-tree).

## 2. Turn check

**Prompts:** Always loaded: 41.8k; with every on-demand file: 43.3k.

```mermaid
flowchart TD
    T["New turn"] --> S
    subgraph BODY["body.md (9.6k)"]
        S{"<b>§ Load receipt › ¶ Turn check</b><br/>run.exploration state"}
        S -->|active| R{"Receipt present?"}
        R -->|no| L["🔗 Recovery load (section 1, no resets)"]
    end
    S -->|paused / closed| NX["Not an explore turn:<br/>no contract, no load"]
    NX -.->|resume-explore| RES[["steps/resume.md (1.6k)<br/><b>§ Resume</b>: recovery load + intent=resume"]]
    R -->|yes| H
    L --> H
    subgraph INS["instructions.md (13.1k)"]
        H["Handle the message"] --> R3{"<b>3. Direct-looking request classification</b><br/>'Implement / Fix / Add …'?"}
        R3 -->|yes| IDEA["Initial content of a candidate idea<br/>(never an authorization)"]
        R3 -->|no| LV{"<b>4. Leave confirmation</b><br/>dominant intent leads out?"}
        LV -->|yes| LS(["<b>¶ Selector</b>: Stay / Pause / Close"])
        LS -->|Stay| STAY["<b>¶ Stay</b>: re-ask, run nothing"]
        LS -->|Pause| P[("<b>¶ Pause</b><br/>explore-idea@1 intent=pause")]
        LS -->|Close| C[("<b>¶ Close</b><br/>intent=close-explore + reset slice and DB machines")]
    end
    LV -->|no| CL
    IDEA --> CL
    STAY --> CL
    subgraph COM["steps/common.md (19.1k)"]
        CL["<b>¶ Pre-crystallization closure</b><br/>one genuine question, or the stage-aware next-step reminder"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class RES lazy
```

A skill that ends only by reporting, such as
[from-backlog](../skills/from-backlog.md), is not *leaving*: exploration stays at
its stage. A user-invoked [to-backlog](../skills/to-backlog.md) capture is a
scoped write exception of rule 1.

> **Links:** [from-backlog](../skills/from-backlog.md) ·
> [to-backlog](../skills/to-backlog.md) ·
> [section 1](#1-load)

## 3. Idea stages (`explore-idea@1`)

### 3.1 State machine

**Prompts:** Always loaded: 25.3k; with every on-demand file: 25.3k.

```mermaid
stateDiagram-v2
    [*] --> explore_change
    explore_change --> poc_lane: intent=poc-lane
    explore_change --> review_edge_cases: next-step
    poc_lane --> review_edge_cases: Continue with Cn
    review_edge_cases --> poc_lane: explicit POC request
    implementation_details --> poc_lane: explicit POC request
    crystallize --> poc_lane: explicit POC request
    review_edge_cases --> implementation_details: E list recorded + next-step
    implementation_details --> crystallize: I list recorded + next-step
    crystallize --> [*]: documents emitted → explore-slice@1

    explore_change: explore-change (What / Why)
    poc_lane: poc-lane (C1..Cn)
    review_edge_cases: review-edge-cases (E1..En)
    implementation_details: implementation-details (I1..In)
    crystallize: crystallize
    note right of explore_change: stage-machine-explore.md (6.3k) · steps/common.md (19.1k)
```

`goto target=<stage> reason=<user-request|correction>` moves anywhere backward;
forward only when every earlier section is `agreed` (`MISSING_PRECONDITIONS` →
`resume_at`). Source: `steps/common.md` **¶ Sections and `goto`**.

### 3.2 Decisions per stage

**Prompts:** Always loaded: 41.0k; with every on-demand file: 66.2k.

```mermaid
flowchart TD
    subgraph INTAKE["steps/issue-intake.md (19.9k) (when an issue enters)"]
        IR["<b>¶ Intake reading</b>"] --> MAT{"<b>¶ Mature issue</b><br/>ready_to_propose_form?"}
        MAT -->|yes| FAST["<b>1. Precheck · 2. Summary</b>"]
        FAST --> FR3(["<b>3. One round</b><br/>work question + drift check"])
        FR3 --> FO["<b>4. Outcome</b>"]
        FO -->|work| SEED
        FO -->|context| CTX
        MAT -->|no| WQ(["<b>¶ Work question</b><br/>work / context"])
        WQ -->|work| SEED["<b>§ Seeding</b> → <b>§ Drift check</b><br/>→ <b>§ Resume at the first open section</b>"]
        WQ -->|context| CTX["<b>¶ On context</b>: reference only"]
    end
    subgraph COM["steps/common.md (19.1k) — stage 1"]
        EC["<b>¶ Explore change stage</b><br/>open discovery"] --> AC{"<b>¶ Approach comparison</b><br/>several defensible approaches?"}
        AC -->|yes| ACQ(["Recommend + alternatives;<br/>user chooses"])
        AC -->|no| POT
        ACQ --> POT{"<b>¶ POC trigger</b><br/>competing strategies or root-cause theories?"}
        POT -->|no| MQ(["Maturity question:<br/>move to Review edge cases?"])
        MC{"<b>¶ Material change</b><br/>idea changed?"}
    end
    SEED --> EC
    MC -->|yes| EC
    POT -.->|yes| GO
    subgraph POCE["steps/poc-entry.md (5.4k)"]
        GO(["<b>¶ Go/no-go (stop 1)</b><br/>run a POC?"])
    end
    GO -->|no| MQ
    GO -.->|yes| C2
    subgraph POCL["steps/poc-lane.md (11.0k)"]
        C2(["<b>¶ Stop 2 — candidate list agreement</b><br/>C1..Cn"]) --> ISO["<b>¶ Reversible isolation</b><br/>worktree.js create (sibling worktree)"]
        ISO --> EX[["🔗 <b>¶ POC execution (pinned profile)</b><br/>sai-direct-build-worker --no-specs"]]
        EX --> V{"<b>¶ Verdict</b><br/>Cn wins / none"}
        V -->|"Cn wins"| M3(["<b>¶ Stop 3 — verdict menu</b><br/>Continue with Cn / Stay here"])
        M3 -->|"Stay here"| STAY["Keep discussing the verdict in the lane<br/>(nothing asked)"]
        M3 -->|"Continue with Cn"| DQ(["<b>¶ Destroy question (every lane exit)</b><br/>Destroy / Keep the POC"])
        V -->|"none (no advancement option)"| DQN(["Destroy question"])
        DQN --> WAIT["Report what was learned, wait for instructions"]
    end
    MQ -->|next-step| E2
    DQ -->|Continue| E2
    subgraph RE["steps/review-edge-cases.md (3.2k) + list-writing.md (4.3k)"]
        E2["<b>¶ Edge-case review gate</b><br/>terminology, E list, lightweight probe"] --> E2Q(["<b>¶ Display and question</b><br/>confirm E1..En"])
    end
    E2Q --> PCC{"<b>¶ Presentation currency</b><br/>latest list includes every agreed change?"}
    PCC -->|no| E2
    PCC -->|yes| LST["<b>¶ List stages</b><br/>record list, then advance (two events)"]
    LST --> I3
    subgraph ID["steps/implementation-details.md (3.4k) + list-writing.md (4.3k)"]
        I3["<b>¶ Implementation details stage</b><br/>I list, or proposed '- None'"] --> I3Q(["<b>¶ Display and question</b><br/>confirm I1..In"])
        I3Q --> LSS["<b>¶ Later native stage selector</b> (optional)"]
    end
    LSS -->|next-step| CR[["🔗 Crystallize (section 4)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class LSS lazy
    style INTAKE stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style POCE stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class EX subagent
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md)
> (POC execution, `--no-specs`) · [from-backlog](../skills/from-backlog.md) (one
> source of the issue that issue intake reads) ·
> [section 4](#4-crystallize)

## 4. Crystallize

**Prompts:** Always loaded: 117.5k; with every on-demand file: 120.2k.

```mermaid
flowchart TD
    E["Enter crystallize"] --> FP
    subgraph CP["steps/crystallization-protocol.md (24.4k)"]
        FP{"<b>¶ Tool-composed intake (fast path)</b><br/>mature issue, all sections from issue?"}
        FP -->|yes| FPS{"intake reading has change.name?"}
        FPS -->|no| FSA{"slicing assessment fires?"}
        FSA -->|yes| OD
        FPS -->|yes| FNS
        FSA -->|no| FNS["change.specs present, else ¶ No-specs question"]
        FNS --> CMP>"change-document.js compose"]
        FP -->|no| OD{"<b>¶ Open decisions first</b><br/>undefined behaviors left?"}
        NS(["<b>¶ No-specs question</b><br/>per candidate: Specs: none?"])
        EO>"<b>¶ Explore origin</b><br/>change-telemetry.js explore-origin"]
        SH{"Shape"}
        ONE["<b>5. Crystallization protocol (single change)</b>"]
        SL["<b>6. Crystallization protocol (sliced feature)</b><br/>Walking Skeleton = slice 1"]
        S0["<b>¶ Slice 0 (refactor-first)</b>"]
        CLOSE["<b>¶ Crystallization-turn close (shared)</b><br/>change-document.js check-set"]
        PRE>"<b>¶ Reference precheck</b><br/>issue-precheck.js check<br/>missing → Creates: / replace / ask"]
        EM[("<b>1. Document emit</b><br/>sai-state emit explore-slice@1 --document-file …")]
        HY{"check result"}
        PTR["<b>2. Load the pointer</b><br/>next.follow → route-selector.md (81.2k)"]
        PRINT["<b>3. Print the documents</b>"]
        ACT["<b>4. Act on the loaded file</b><br/>route_choice_reply_pending = true"]
    end
    OD -->|yes| ODQ
    subgraph ODF["steps/open-decisions.md (2.7k)"]
        ODQ(["<b>¶ Questions</b>: one per decision"]) --> ODO["<b>¶ Outcomes</b>: Answered → Decisions<br/>Left open → Undecided:"]
    end
    OD -->|no| SA
    ODO --> SA
    subgraph SAF["steps/slicing-assessment.md (6.1k)"]
        SA{"<b>¶ Size judgment</b><br/>too big?"} --> FR{"<b>¶ Integration-point friction judgment</b><br/>hostile integration site?"}
        FR --> RT["<b>¶ Routing</b>"]
    end
    RT --> SH
    SH -->|"fits, no friction"| ONE
    SH -->|"fits, friction"| S0
    SH -->|too big| SL
    S0 --> SL
    ONE & SL --> NS
    NS --> LG
    subgraph LGF["steps/crystallization-language-gates.md (5.8k)"]
        LG["<b>8. Crystallization language gate</b>"]
    end
    LG --> EO --> CLOSE
    CMP --> CLOSE
    CMP -->|"compose, check, or emit rejected"| OD
    CLOSE --> PRE --> HY
    HY -->|"ok, flagged lines"| HJ["<b>¶ Hygiene judgment</b><br/>verdicts file"] --> EM
    HY -->|ok| EM
    HY -->|"violation / invalid (≤ 2 retries)"| CLOSE
    EM --> PTR --> PRINT --> ACT --> RS[["🔗 Route selection (section 5)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class HJ lazy
    style ODF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [section 5](#5-route-selection)

## 5. Route selection

**Prompts:** Always loaded: 108.9k; with every on-demand file: 115.9k.

```mermaid
flowchart TD
    subgraph RSF["steps/route-selector.md (81.2k)"]
        X{"<b>§ Expert review checkpoint</b><br/>1. The answer: expertReview.explore"}
        X -->|unset| XQ(["<b>2. The question</b>: review with an expert?"])
        X -->|"auto / ask"| XR
        XQ -->|yes| XR["🔗 <b>3. The product · 4. The review</b><br/>sai-adversarial-expert-review-worker"]
        XR --> XD{"<b>5. The decision</b><br/>keep correction?"}
        XD --> XA["<b>6. The amendment · 7. Close</b>"]
        X -->|no| R1
        XQ -->|no| R1
        XA --> R1
        R1(["<b>§ Optional pre-route actions › ¶ Round 1</b><br/>1. Backlog question · 2. Branch question · 3. Assignment question"])
        R1 --> R2C{"<b>¶ Round 2</b> applies?<br/>backlog = publish and no auto_approve"}
        R2C -->|yes| R2(["<b>1. Publication approval</b><br/>confirm / edit / cancel"])
        R2C -->|no| AR1
        R2 --> AR1["🔗 <b>¶ After round 2, in dependency order</b><br/>1. Publication (to-backlog)"]
        AR1 --> PS{"backlog = publish-stop?"}
        PS -->|yes| PSC["<b>§ Publish and stop close</b><br/>print issue links, no route<br/>(no branch, no assignment)"]
        PS -->|no| AR2["🔗 2. Branch name · 3. Base preparation (new-change-branch)<br/>· 4. Assignment"]
        AR2 --> GATE["<b>¶ Completion gate</b>"]
        GATE --> R3(["<b>§ Native route picker</b> (round 3)<br/>+ <b>§ Branch base question</b><br/>+ <b>§ Publication question</b><br/>+ <b>§ Direct Build continuation</b>"])
        R3 -->|"invalid / cancelled"| R3
        R3 --> AVA["<b>§ After a valid answer</b>"]
        AVA --> BCP["🔗 <b>§ Branch creation point</b><br/>new-change-branch (local)"]
        BCP --> BSR["<b>§ Branch strategy record</b>"]
        BSR --> RC[("explore-slice@1 intent=route-choice")]
        RC --> RST["<b>§ Route start</b><br/>dispose explorers"]
        RST --> SEL{"<b>§ Selection and route state</b><br/>first pending slice; route?"}
        SEL -->|Manual| MN["🔗 <b>¶ Post-Manual handoff and recommendation</b><br/>/sai-plan in a new chat"]
    end
    SEL -->|Plan - Unattended| PL[["🔗 steps/pipeline-plan-unattended.md (12.2k) (section 6)"]]
    SEL -->|Direct Build - Unattended| DB[["🔗 steps/pipeline-direct-build.md (15.5k) (section 7)"]]
    MN -.->|sliced set| HW
    subgraph HWF["steps/handoff-warming.md (6.9k)"]
        HW{"<b>§ Whether to warm</b>"} --> HQ(["<b>§ Question</b>: interval, duration"]) --> HA["<b>§ Arm</b>"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style HWF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR subagent
```

How the rounds drive the skills:

- **Before round 1:** read-only `inspect-assignment` / `propose-assignment` of
  the [to-backlog](../skills/to-backlog.md) tool for a linked issue.
- **Round 1 backlog question:** [to-backlog](../skills/to-backlog.md)
  *Prepare for a caller* builds the proposal from the stored documents.
- **Round 2:** the answer goes back as *Act on a supplied answer*; then
  `backlog-origin-transport.md` writes the issue URLs into the stored documents.
- **Round 3 publication question:** records the set's answer that the routes
  later hand to [to-pr](../skills/to-pr.md) § 5 (sections 6 and 7).

> **Links:** [to-backlog](../skills/to-backlog.md) ·
> [to-pr](../skills/to-pr.md) · [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [`/sai-plan`](sai-plan.md) (Manual hand-off) · routes → [section 6](#6-plan---unattended-route),
> [section 7](#7-direct-build---unattended-route)

## 6. Plan - Unattended route

**Prompts:** Always loaded: 44.7k; with every on-demand file: 44.7k.

`steps/pipeline-plan-unattended.md`. Explore only supervises: the plan
coordinator owns workers, checks, review rounds, and commits.

```mermaid
sequenceDiagram
    participant E as explore session<br/>steps/pipeline-plan-unattended.md (12.2k)
    participant S as sai-state (explore-slice@1)
    box rgba(37,99,235,0.12) Subagents
        participant P as sai-plan-coordinator (subagent)<br/>plan/coordinator.md (25.5k)
    end
    Note over E,S: Dispatch
    E->>S: block --export (first pending slice)
    Note over E: Expert review: read expertReview.plan
    E->>P: ready prompt
    P-->>E: event: ready
    E->>P: --report-dir, --document-file, --document-hash,<br/>--publish, --build-publish, --expert-review
    Note over E,P: Coordinator reports
    P-->>E: progress-sai-1.yaml
    E->>S: Slice machine: intent=complete (sai-1 → sai-2)
    E->>P: Continue the run.
    P-->>E: progress-sai-2.yaml
    E->>S: Slice machine: intent=complete (sai-2 → implement)
    E->>P: Continue the run.
    alt needs_input (E3)
        P-->>E: question + options
        E->>E: native picker to the user
        E->>P: answer
    end
    P-->>E: completed (closing_report, build_command)
    Note over E: Close: print report, review → build → next-slice<br/>design completed: steps/handoff-warming.md (6.9k) arms the hand-off wait
    E->>S: next-slice on Implement: intent=next-slice
```

`failed` / `cancelled` → **Stop and retry**: abort the coordinator, `intent=fail`,
slice parked.

With `--publish yes`, the plan coordinator publishes a draft request through
`sai/commands/plan/publication.md` → [to-pr](../skills/to-pr.md) § 5 before its
`completed` report.

> **Links:** [sai-plan-coordinator](../coordinators/sai-plan.md) ·
> [to-pr](../skills/to-pr.md)

## 7. Direct Build - Unattended route

**Prompts:** Always loaded: 163.3k; with every on-demand file: 163.3k.

`steps/pipeline-direct-build.md`. The explore session itself follows the
[Direct Build coordinator](../coordinators/explore-direct-build.md) card.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> waiting: recordedList (documents emitted)
    waiting --> build_implement: route-choice + direct-build
    waiting --> sai_1: route-choice + plan
    build_implement --> backfill: complete
    backfill --> archive: complete
    archive --> waiting: complete (slice done)
    sai_1 --> sai_2: complete
    sai_2 --> implement: complete
    implement --> waiting: next-slice
    build_implement --> waiting: fail / cancel (parked)
    backfill --> waiting: fail / cancel (parked)
    archive --> waiting: fail / cancel (parked)
    waiting --> build_implement: auto-continue
    waiting --> build_implement: resume-direct-build (parked stage)
    waiting --> backfill: resume-direct-build (parked stage)
    waiting --> archive: resume-direct-build (parked stage)
```

```mermaid
flowchart TD
    subgraph PDB["steps/pipeline-direct-build.md (15.5k)"]
        OSS["<b>¶ Ordered slice selection</b><br/>first pending slice"] --> DSP["<b>¶ Dispatch</b><br/>active_change, block --export"]
        DSP --> SME[("<b>¶ Slice-machine emits</b><br/>intent=direct-build / auto-continue")]
        SME --> CARD[["🔗 direct-build-coordinator.md (66.6k)"]]
        CARD --> TR["<b>¶ Terminal report</b>"]
        TR --> SSC{"<b>¶ Successful slice completion transition</b><br/>clean archive?"}
        SSC -->|"yes, pending slices, continuation = yes"| SME
        SSC -->|"yes, no uncompleted slice"| EXH["No selector: terminal report and navigation once"]
        SSC -->|"yes, continuation = no"| PICK[["route-selector.md (81.2k) § Native route picker"]]
        SSC -->|no| PARK[("intent=fail → parked")]
    end
```

Inside the card, Step 1 assigns the linked issue (`backlog-implementation-start.md`,
[to-backlog](../skills/to-backlog.md) tool) and § Close publishes when the set's
answer is `yes` (`sai/commands/build/publication.md` → [to-pr](../skills/to-pr.md) § 5).

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md)

## Load tree

Root: `commands/claude/sai-explore.md`, installed as `commands/sai-explore.md`. Always loaded: 92.5k; with every on-demand file: 227.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 33 nodes, 18 conditional, 4 skills, 0 unresolved, 227.8k chars
commands/sai-explore.md  (0.9k)
  [skill] fetch
  sai/commands/explore/body.md  (9.6k)
    sai/policies/verified-precondition-handback.md  (1.8k)
    sai/policies/public-chat.md  (7.1k)
    sai/policies/tool-access.md  (4.2k)
    sai/policies/prereqs-paths.md  (0.8k)
    sai/policies/prereqs-check.md  (1.9k)
    [skill] safe-operations
    [skill] budget
    sai/commands/explore/instructions.md  (13.1k)
      sai/commands/explore/steps/common.md  (19.1k)
        ? sai/commands/explore/steps/issue-intake.md  (19.9k)
          ? sai/policies/issue-origin-preservation.md  (3.7k)
            ? sai/policies/stage-machine-documents.md  (10.0k)
        ? sai/commands/explore/steps/resume.md  (1.6k)
        ? sai/commands/explore/steps/stage-selectors.md  (3.3k)
        ? sai/commands/explore/steps/poc-entry.md  (5.4k)
      sai/policies/stage-machine.md  (12.5k)
        sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/stage-machine-explore.md  (6.3k)
      ? sai/policies/explore-agent.md  (11.2k)
        ? sai/policies/worker-report-transport.md  (12.1k)
          ? sai/policies/stage-machine-steps.md  (5.6k)
          ? sai/policies/worker-report-author.md  (2.6k)
          ? sai/policies/worker-report-receiver.md  (18.9k)
          ? sai/policies/worker-report-budget.md  (5.3k)
        ? sai/policies/tool-results.md  (3.0k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/question-context.md  (2.0k)
    sai/policies/tool-resolution.md  (7.7k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
    ? sai/policies/investigation-batch.md  (2.4k)
    ? sai/commands/explore/steps/explorer-dispatch.md  (3.2k)
    ? sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/commands/explore/steps/issue-url-import.md  (3.6k)
```

```mermaid
flowchart LR
    N0["commands/sai-explore.md (0.9k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/explore/body.md (9.6k)<br/>explore card"]
        N3["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N4["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N5["policies/tool-access.md (4.2k)<br/>capability profile check"]
        N6["policies/prereqs-paths.md (0.8k)<br/>OpenSpec path table"]
        N7["policies/prereqs-check.md (1.9k)<br/>prereqs.js verdict literals"]
        N8["🔗 safe-operations skill"]
        N9["🔗 budget skill"]
        N10["commands/explore/instructions.md (13.1k)<br/>explore contract, step loading"]
        N11["commands/explore/steps/common.md (19.1k)<br/>stage rules"]
        N18["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N19["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N20["policies/stage-machine-explore.md (6.3k)<br/>explore machines"]
        N28["policies/remember.md (2.8k)<br/>standing session rules"]
        N29["🔗 token-efficient-languages skill"]
        N30["policies/question-context.md (2.0k)<br/>question shape"]
        N31["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N12["commands/explore/steps/issue-intake.md (19.9k)<br/>issue intake"]
        N13["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N14["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N15["commands/explore/steps/resume.md (1.6k)<br/>resume-explore"]
        N16["commands/explore/steps/stage-selectors.md (3.3k)<br/>native stage selectors"]
        N17["commands/explore/steps/poc-entry.md (5.4k)<br/>POC go/no-go"]
        N21["policies/explore-agent.md (11.2k)<br/>explorer contract"]
        N22["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N23["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N24["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N25["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N26["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N27["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N32["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N33["policies/investigation-batch.md (2.4k)<br/>executor batches before crystallization"]
        N34["commands/explore/steps/explorer-dispatch.md (3.2k)<br/>two-phase explorer startup"]
        N35["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N36["commands/explore/steps/issue-url-import.md (3.6k)<br/>issue URL import"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N2 --> N6
    N2 --> N7
    N2 --> N8
    N2 --> N9
    N2 --> N10
    N10 --> N11
    N11 -.->|"an issue enters"| N12
    N12 --> N13
    N13 -.->|"document registration, amendment, or export"| N14
    N11 -.->|"resume-explore"| N15
    N11 -.->|"maturity question selector"| N16
    N11 -.->|"POC trigger or poc-lane"| N17
    N10 --> N18
    N18 --> N19
    N10 --> N20
    N10 -.->|"explorer result has ladder_discards"| N21
    N21 --> N22
    N22 -.->|"progress report to a step machine"| N23
    N22 -.->|"saving a report as a routed worker"| N24
    N22 -.->|"subagent operation or report receipt"| N25
    N22 -.->|"dispatching a budget agent"| N26
    N21 -.->|"before reading a tool result"| N27
    N2 --> N28
    N28 --> N29
    N2 --> N30
    N2 --> N31
    N2 -.->|"a stop on an error"| N32
    N2 -.->|"first executor dispatch"| N33
    N2 -.->|"first explorer dispatch"| N34
    N2 -.->|"live workers of a parked slice"| N35
    N2 -.->|"request is one https URL"| N36
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N12,N13,N14,N15,N16,N17,N21,N22,N23,N24,N25,N26,N27,N32,N33,N34,N35,N36 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [budget](../skills/budget.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

Index of every node this page cites; each section also links its own at its foot.

| Node | Page |
|---|---|
| fetch skill | [skills/fetch.md](../skills/fetch.md) |
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `sai-direct-build-worker` (also POC lane) | [workers/sai-direct-build-worker.md](../workers/sai-direct-build-worker.md) |
| `sai-plan-coordinator` | [coordinators/sai-plan.md](../coordinators/sai-plan.md) |
| `sai-adversarial-expert-review-worker` | [workers/sai-adversarial-expert-review-worker.md](../workers/sai-adversarial-expert-review-worker.md) |
| `budget-explorer` (two-phase ready → task) | [workers/budget-explorer.md](../workers/budget-explorer.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| from-backlog skill | [skills/from-backlog.md](../skills/from-backlog.md) |
| to-backlog skill | [skills/to-backlog.md](../skills/to-backlog.md) |
| to-pr skill | [skills/to-pr.md](../skills/to-pr.md) |
| new-change-branch skill | [skills/new-change-branch.md](../skills/new-change-branch.md) |
| safe-operations skill | [skills/safe-operations.md](../skills/safe-operations.md) |
| budget skill | [skills/budget.md](../skills/budget.md) |
| token-efficient-languages skill | [skills/token-efficient-languages.md](../skills/token-efficient-languages.md) |
| `/sai-plan` (Manual hand-off target) | [commands/sai-plan.md](sai-plan.md) |

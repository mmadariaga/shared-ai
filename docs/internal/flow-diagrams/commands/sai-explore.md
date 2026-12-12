# `/sai-explore`

| | |
|---|---|
| Kind | Command (main session is the coordinator) |
| Size | Always loaded: 72.9k; with every on-demand file: 149.3k. |
| Wrappers | `commands/claude/sai-explore.md`, `commands/opencode/sai-explore.md` |
| Card | `sai/commands/explore/body.md` → `sai/commands/explore/instructions.md` |
| Steps | `sai/commands/explore/steps/*.md` |
| State machines | `explore-idea@1`, `explore-slice@1`, `direct-build-run@1` (`sai/policies/stage-machine*.md`) |
| User page | [`docs/commands/sai-explore.md`](../../../commands/sai-explore.md) |

## Role

A read-only thinking partner. The main session discusses an idea through four
stages, crystallizes it into one or more change documents stored in `sai-state`,
then lets the user pick a route: **Direct build** (this session follows the Direct Build
coordinator card), **Plan** (hand-off to `/sai-plan` in a new chat), or **Parar**
(open the leave selector without starting a route).
Discovery research is delegated to `budget-explorer`; the session itself only
reads `openspec/`, its fetched cards, and machine state.

Each box opens with the title of the part of the card that owns it, marked as
the [legend](../README.md#diagram-legend) says: `§` heading, `¶` bold-lead paragraph, `N.` numbered step. The enclosing frame names the file.

## 1. Load

**Prompts:** Always loaded: 29.7k; with every on-demand file: 52.0k.

From the wrapper to the load receipt. Runs on every invocation, and again as a
*recovery load* on a turn that finds no receipt.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-explore.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope:<br/>command_name, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]]
    F --> BH
    subgraph BODY["sai/commands/explore/body.md (4.5k)"]
        BH["🔗 <b>§ Behaviors</b><br/>budget-explorer skill · research → budget-explorer<br/>explorers live until the route starts"]
        BH --> LI["<b>§ Load instructions (in order)</b><br/>instructions.md (8.9k), remember.md (2.8k), question-context.md (2.0k),<br/>tool-resolution.md (7.7k)"]
        LI --> INV{"Invocation turn?"}
        INV -->|yes| HOW["Dispose live workers of a parked Direct Build slice"]
        HOW --> SPR[("sai-state spawn --key &lt;stable-key&gt;<br/>--reset explore-idea@1 --reset explore-slice@1<br/>--reset direct-build-run@1")]
        INV -->|"no (recovery load)"| SP[("sai-state spawn --key &lt;stable-key&gt;")]
        SPR & SP -->|fails| SF["<b>§ Load receipt › ¶ Spawn failure</b><br/>show the store error, stop"]
        SPR --> LANG["<b>Chat language</b><br/>chat-language.md (3.0k)"]
        SP --> LANG
        LANG --> URL{"<b>Issue URL import</b><br/>invocation turn and arguments_value = one https URL?"}
        URL -->|no| RUN["<b>§ Run</b><br/>handle arguments_value"]
    end
    URL -.->|yes| D1
    subgraph IUI["steps/issue-url-import.md (2.4k)"]
        D1>"<b>1. Import</b><br/>issue-import.js explore --reference"] --> D2{"<b>2. Outcome</b><br/>status"}
    end
    D2 -->|"not-issue"| RUN
    D2 -->|"detect-failed (script failures included)"| DF(["retry / continue without import"])
    DF -->|retry| D1
    DF -->|"continue without import"| RUN
    D2 -->|"read-failed"| RF(["retry / stop"])
    RF -->|retry| D1
    RF -->|stop| RFS["Exploration stays active, no candidate idea"]
    D2 -.->|imported| INTAKE[["🔗 steps/issue-intake.md (20.0k) (section 3)"]]
    INTAKE --> RUN
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class INTAKE lazy
    style IUI stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [from-backlog](../skills/from-backlog.md) (`issue-import.js` reuses its tool and
> provider registry) ·
> issue intake → [section 3.2](#32-decisions-per-stage) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [budget-executor](../workers/budget-executor.md) (loaded at the first command batch) ·
> [section 3](#3-idea-stages-explore-idea1)

Load receipt (`body.md` § Load receipt) = the id `sai-state spawn` returns after
the latest `/sai-explore` invocation. The full load is drawn in
[Load tree](#load-tree).

## 2. Turn check

**Prompts:** Always loaded: 30.7k; with every on-demand file: 31.5k.

```mermaid
flowchart TD
    T["New turn"] --> S
    subgraph BODY["body.md (4.5k)"]
        S{"<b>§ Load receipt › ¶ Turn check</b><br/>run.exploration state"}
        S -->|active| R{"Receipt present?"}
        R -->|no| L["🔗 Recovery load (section 1, no resets)"]
    end
    S -->|paused / closed| NX["Not an explore turn:<br/>no contract, no load,<br/>except a resume request"]
    NX -.->|resume-explore| RES[["steps/resume.md (0.7k)<br/><b>§ Resume</b>: recovery load + intent=resume"]]
    R -->|yes| H
    L --> H
    subgraph INS["instructions.md (8.9k)"]
        H["Handle the message"] --> R3{"<b>2. Direct-looking request classification</b><br/>'Implement / Fix / Add …'?"}
        R3 -->|yes| IDEA["Initial content of a candidate idea<br/>(never an authorization)"]
        R3 -->|no| LV{"<b>3. Leave confirmation</b><br/>dominant intent leads out?"}
        LV -->|yes| LS(["<b>¶ Selector</b>: Stay / Pause / Close"])
        LS -->|Stay| STAY["<b>¶ Stay</b>: re-ask, run nothing"]
        LS -->|Pause| P[("<b>¶ Pause</b><br/>explore-idea@1 intent=pause")]
        LS -->|Close| C[("<b>¶ Close</b><br/>intent=close-explore + reset slice and DB machines")]
    end
    LV -->|no| CL
    IDEA --> CL
    STAY --> CL
    subgraph COM["steps/common.md (17.3k)"]
        CL["<b>¶ Pre-crystallization closure</b><br/>one genuine question, or the stage-aware next-step reminder"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class RES lazy
```

A skill that ends only by reporting is not *leaving*: exploration stays at its
stage. A user-invoked [to-backlog](../skills/to-backlog.md) capture is a scoped
write exception of rule 1. The `resume-explore` token is recognized by
`steps/common.md` ¶ Resume (`resume-explore` recognition), which loads `steps/resume.md`.

> **Links:** [to-backlog](../skills/to-backlog.md) ·
> [section 1](#1-load)

## 3. Idea stages (`explore-idea@1`)

### 3.1 State machine

**Prompts:** Always loaded: 23.5k; with every on-demand file: 23.5k.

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
    note right of explore_change: stage-machine-explore.md (6.2k) · steps/common.md (17.3k)
```

`goto target=<stage> reason=<user-request|correction>` moves anywhere backward;
forward only when every earlier section is `agreed` (`MISSING_PRECONDITIONS` →
`resume_at`). Source: `steps/common.md` **¶ Sections and `goto`**.

### 3.2 Decisions per stage

**Prompts:** Always loaded: 39.2k; with every on-demand file: 64.5k.

```mermaid
flowchart TD
    subgraph INTAKE["steps/issue-intake.md (20.0k) (when an issue enters)"]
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
    subgraph COM["steps/common.md (17.3k) — stage 1"]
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

**Prompts:** Always loaded: 111.0k; with every on-demand file: 113.7k.

```mermaid
flowchart TD
    E["Enter crystallize"] --> FP
    subgraph CP["steps/crystallization-protocol.md (24.6k)"]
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
        PTR["<b>2. Load the pointer</b><br/>next.follow → route-selector.md (74.6k)"]
        PRINT["<b>3. Print the documents</b>"]
        ACT["<b>4. Act on the loaded file</b><br/>expert checkpoint or active slice pointer"]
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

**Prompts:** Always loaded: 89.9k; with every on-demand file: 89.9k.

```mermaid
flowchart TD
    subgraph RSF["steps/route-selector.md (74.6k)"]
        X{"<b>§ Expert checkpoint</b><br/>1. Reuse mode or read expert.explore"}
        X -->|"unset / invalid / unreadable"| XQ(["<b>2. The question</b><br/>canonical Start set"])
        X -->|"auto / ask"| XR
        XQ -->|"auto / ask"| XR["🔗 <b>3. The product · 4. The expert pass</b><br/>sai-expert-worker"]
        XR -->|"unusable report"| XF{"Retry or decline"}
        XF -->|retry| XR
        XF -->|decline| SB
        XR --> XD{"<b>5. The decision</b><br/>auto decides · ask asks once if there is a correction"}
        XD -->|"interrupted: resume"| XD
        XD -->|"interrupted: retry or decline"| XF
        XD --> XA["<b>6. The amendment · 7. Close</b><br/>store all kept amendments"]
        X -->|no| SB
        XQ -->|no| SB
        XQ -->|unresolved| XQ
        XA -->|complete| SB
        SB(["<b>§ Shared batch</b><br/>1. Backlog question · 2. Assignment question · 3. Route question"])
        SB --> PA{"<b>§ Publication approval</b> applies?<br/>backlog = publish and no auto_approve"}
        PA -->|yes| PAQ(["<b>1. Publication approval</b><br/>confirm / edit / cancel"])
        PA -->|no| AFTER
        PAQ --> AFTER["🔗 <b>§ After the shared batch</b><br/>publication (to-backlog) · published state"]
        AFTER --> PS{"backlog = publish-stop?"}
        PS -->|yes| PSC["<b>§ Publish and stop close</b><br/>print issue links, no route"]
        PS -->|no| ROUTE{"<b>§ Selection and route state</b><br/>first pending slice; route?"}
        ROUTE -->|Plan| MN["🔗 <b>§ Plan hand-off</b><br/>one /sai-plan example, no worker"]
        ROUTE -->|Parar| LV["<b>§ Leave selector</b><br/>Stay · Pause · Close"]
        ROUTE -->|Direct build| BN[["🔗 <b>§ Branch name and base preparation</b><br/>new-change-branch prepare"]]
        BN --> DBB(["<b>§ Direct Build batch</b><br/>branch · PR/MR publication · base · auto-continue"])
        DBB --> BCP["🔗 <b>§ Branch creation point</b><br/>new-change-branch (local)"]
        BCP --> BSR["<b>§ Branch strategy record</b><br/>then record the publication answer"]
        BSR --> RC[("explore-slice@1 intent=route-choice")]
        RC --> RST["<b>§ Route start</b><br/>dispose explorers"]
        RST --> SEL[["🔗 steps/pipeline-direct-build.md (15.2k) (section 7)"]]
    end
    MN -.->|Stored documents| PLAN[["🔗 section 6"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR subagent
```

How the batches drive the skills:

- **Expert checkpoint:** before the shared batch, on every route; the
  [sai-expert-worker](../workers/sai-expert-worker.md) reads the stored documents and
  returns corrections the coordinator applies before publication.
- **Before the shared batch:** read-only `inspect-assignment` / `propose-assignment` of
  the [to-backlog](../skills/to-backlog.md) tool for a linked issue.
- **Shared batch backlog question:** [to-backlog](../skills/to-backlog.md)
  *Prepare for a caller* builds the proposal from the stored documents.
- **Publication approval:** the answer goes back as *Act on a supplied answer*; then
  `backlog-origin-transport.md` writes the issue URLs into the stored documents.
- **Direct Build batch PR/MR question:** records the set's answer that the route
  later hands to [to-pr](../skills/to-pr.md) § 5 (section 7).

> **Links:** [to-backlog](../skills/to-backlog.md) ·
> [to-pr](../skills/to-pr.md) · [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [`/sai-plan`](sai-plan.md) (Plan hand-off) · routes → [section 6](#6-plan-hand-off),
> [section 7](#7-direct-build-route)

## 6. Plan hand-off

**Prompts:** Always loaded: 74.6k; with every on-demand file: 74.6k.

`steps/route-selector.md` § Plan hand-off. Explore prints one `/sai-plan` example
for the first slice, using that slice's own published, importable backlog URL or
its intro placeholder, and ends the invocation. No worker, no branch, no wait.

```mermaid
sequenceDiagram
    participant E as explore session<br/>steps/route-selector.md (74.6k) § Plan hand-off
    participant U as user
    Note over E: Read the first slice's own Backlog origin
    alt usable URL
        E->>U: /sai-plan <url>
    else no usable URL
        E->>U: /sai-plan + intro placeholder (...)
        Note over U: replace the entire placeholder with the complete<br/>matching document from crystallization
    end
    E->>E: dispose explorers, retire the chain, end
    U->>U: run /sai-plan in another chat
```

> **Links:** [`/sai-plan`](sai-plan.md) · [sai-plan coordinator](../coordinators/sai-plan.md)

## 7. Direct Build route

**Prompts:** Always loaded: 156.1k; with every on-demand file: 156.1k.

`steps/pipeline-direct-build.md`. The explore session itself follows the
[Direct Build coordinator](../coordinators/explore-direct-build.md) card.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> waiting: recordedList (documents emitted)
    waiting --> build_implement: route-choice + direct-build
    build_implement --> backfill: complete
    backfill --> archive: complete
    archive --> waiting: complete (slice done)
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
    subgraph PDB["steps/pipeline-direct-build.md (15.2k)"]
        OSS["<b>¶ Ordered slice selection</b><br/>first pending slice"] --> DSP["<b>¶ Dispatch</b><br/>active_change, block --export"]
        DSP --> SME[("<b>¶ Slice-machine emits</b><br/>intent=direct-build / auto-continue")]
        SME --> CARD[["🔗 direct-build-coordinator.md (66.2k)"]]
        CARD --> TR["<b>¶ Terminal report</b>"]
        TR --> SSC{"<b>¶ Successful slice completion transition</b><br/>clean archive?"}
        SSC -->|"yes, pending slices, continuation = yes"| SME
        SSC -->|"yes, no uncompleted slice"| EXH["No selector: terminal report and navigation once"]
        SSC -->|"yes, continuation = no"| PICK[["route-selector.md (74.6k) § Shared batch"]]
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

Root: `commands/claude/sai-explore.md`, installed as `commands/sai-explore.md`. Always loaded: 72.9k; with every on-demand file: 149.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 24 nodes, 13 conditional, 4 skills, 0 unresolved, 149.5k chars
commands/sai-explore.md  (0.7k)
  [skill] fetch
  sai/commands/explore/body.md  (4.5k)
    sai/policies/public-chat.md  (4.4k)
    [skill] budget-explorer
    sai/commands/explore/instructions.md  (8.9k)
      sai/commands/explore/steps/common.md  (17.3k)
        ? sai/commands/explore/steps/issue-intake.md  (20.0k)
          ? sai/policies/issue-origin-preservation.md  (3.7k)
            ? sai/policies/tool-results.md  (2.9k)
            ? sai/policies/stage-machine-documents.md  (10.0k)
        ? sai/commands/explore/steps/resume.md  (0.7k)
        ? sai/commands/explore/steps/stage-selectors.md  (3.3k)
        ? sai/commands/explore/steps/poc-entry.md  (5.4k)
      sai/policies/stage-machine.md  (12.7k)
        sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/stage-machine-explore.md  (6.2k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/question-context.md  (2.0k)
    sai/policies/tool-resolution.md  (7.7k)
    sai/policies/chat-language.md  (3.0k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
    ? [skill] budget-executor
    ? sai/policies/investigation-batch.md  (2.7k)
    ? sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/commands/explore/steps/issue-url-import.md  (2.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-explore.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/explore/body.md (4.5k)<br/>explore card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["🔗 budget-explorer skill"]
        N5["commands/explore/instructions.md (8.9k)<br/>explore contract, step loading"]
        N6["commands/explore/steps/common.md (17.3k)<br/>stage rules"]
        N14["policies/stage-machine.md (12.7k)<br/>sai-state store and verbs"]
        N15["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N16["policies/stage-machine-explore.md (6.2k)<br/>explore machines"]
        N17["policies/remember.md (2.8k)<br/>standing session rules"]
        N18["🔗 token-efficient-languages skill"]
        N19["policies/question-context.md (2.0k)<br/>question shape"]
        N20["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N21["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["commands/explore/steps/issue-intake.md (20.0k)<br/>issue intake"]
        N8["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N9["policies/tool-results.md (2.9k)<br/>meaning of tool outputs"]
        N10["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N11["commands/explore/steps/resume.md (0.7k)<br/>resume-explore"]
        N12["commands/explore/steps/stage-selectors.md (3.3k)<br/>native stage selectors"]
        N13["commands/explore/steps/poc-entry.md (5.4k)<br/>POC go/no-go"]
        N22["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N23["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N24["🔗 budget-executor skill"]
        N25["policies/investigation-batch.md (2.7k)<br/>command-runner batches before crystallization"]
        N26["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N27["commands/explore/steps/issue-url-import.md (2.4k)<br/>issue URL import"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N5 --> N6
    N6 -.->|"an issue enters"| N7
    N7 --> N8
    N8 -.->|"before reading a tool result"| N9
    N8 -.->|"document registration, amendment, or export"| N10
    N6 -.->|"resume-explore"| N11
    N6 -.->|"maturity question selector"| N12
    N6 -.->|"POC trigger or poc-lane"| N13
    N5 --> N14
    N14 --> N15
    N5 --> N16
    N2 --> N17
    N17 --> N18
    N2 --> N19
    N2 --> N20
    N2 --> N21
    N2 -.->|"before an improvised hand-back"| N22
    N2 -.->|"a stop on an error"| N23
    N2 -.->|"on demand"| N24
    N2 -.->|"first command-runner dispatch"| N25
    N2 -.->|"live workers of a parked slice"| N26
    N2 -.->|"request is one https URL"| N27
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N10,N11,N12,N13,N22,N23,N24,N25,N26,N27 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md)

## Links

Index of every node this page cites; each section also links its own at its foot.

| Node | Page |
|---|---|
| fetch skill | [skills/fetch.md](../skills/fetch.md) |
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `sai-direct-build-worker` (also POC lane) | [workers/sai-direct-build-worker.md](../workers/sai-direct-build-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `budget-explorer` | [workers/budget-explorer.md](../workers/budget-explorer.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| from-backlog skill | [skills/from-backlog.md](../skills/from-backlog.md) |
| to-backlog skill | [skills/to-backlog.md](../skills/to-backlog.md) |
| to-pr skill | [skills/to-pr.md](../skills/to-pr.md) |
| new-change-branch skill | [skills/new-change-branch.md](../skills/new-change-branch.md) |
| token-efficient-languages skill | [skills/token-efficient-languages.md](../skills/token-efficient-languages.md) |
| `/sai-plan` (Plan hand-off target) | [commands/sai-plan.md](sai-plan.md) |

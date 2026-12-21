# `/sai-explore`

| | |
|---|---|
| Kind | Command (main session is the coordinator) |
| Size | Always loaded: 53.3k; with every on-demand file: 98.6k. |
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

**Prompts:** Always loaded: 29.4k; with every on-demand file: 36.6k.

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
        BH --> LI["<b>§ Load instructions (in order)</b><br/>instructions.md (8.6k), remember.md (2.8k), question-context.md (2.0k),<br/>tool-resolution.md (7.8k)"]
        LI --> INV{"Invocation turn?"}
        INV -->|yes| HOW["Dispose live workers of a parked Direct Build slice"]
        HOW --> SPR[("sai-state spawn --key &lt;stable-key&gt;<br/>--reset explore-idea@1 --reset explore-slice@1<br/>--reset direct-build-run@1")]
        INV -->|"no (recovery load)"| SP[("sai-state spawn --key &lt;stable-key&gt;")]
        SPR & SP -->|fails| SF["<b>§ Load receipt › ¶ Spawn failure</b><br/>show the store error, stop"]
        SPR --> LANG["<b>Chat language</b><br/>chat-language.md (3.1k)"]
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
    D2 -.->|imported| INTAKE[["🔗 steps/issue-intake.md (4.8k) (section 3)"]]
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

**Prompts:** Always loaded: 23.9k; with every on-demand file: 24.6k.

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
    subgraph INS["instructions.md (8.6k)"]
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
    subgraph COM["steps/common.md (10.8k)"]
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

**Prompts:** Always loaded: 10.8k; with every on-demand file: 10.8k.

```mermaid
stateDiagram-v2
    [*] --> explore_change
    explore_change --> poc_lane: intent=poc-lane (go/no-go yes)
    explore_change --> review_edge_cases: next-step (or go/no-go no)
    poc_lane --> review_edge_cases: Continue with Cn
    review_edge_cases --> poc_lane: poc-lane-late
    implementation_details --> poc_lane: poc-lane-late
    crystallize --> poc_lane: poc-lane-late
    review_edge_cases --> implementation_details: E list confirmed → next-step
    implementation_details --> crystallize: I list confirmed → next-step
    crystallize --> [*]: documents emitted → explore-slice@1

    explore_change: explore-change (What / Why)
    poc_lane: poc-lane (C1..Cn)
    review_edge_cases: review-edge-cases (E1..En)
    implementation_details: implementation-details (I1..In)
    crystallize: crystallize
    note right of explore_change: sai-state --help explore-idea@1 · steps/common.md (10.8k)
```

`goto target=<stage> reason=<user-request|correction>` moves anywhere backward;
forward only when every earlier section is `agreed` (`MISSING_PRECONDITIONS` →
`resume_at`). Source: `steps/common.md` **¶ Sections and `goto`**.

### 3.2 Decisions per stage

**Prompts:** Always loaded: 24.8k; with every on-demand file: 34.8k.

```mermaid
flowchart TD
    subgraph INTAKE["steps/issue-intake.md (4.8k) (when an issue enters: URL import or 4 of 6 issue headings)"]
        IR["<b>¶ Intake reading</b><br/>change-document.js sections"] --> PRE["<b>¶ Precheck</b><br/>when a section is seeded agreed"]
        PRE --> WQ(["<b>¶ Work question</b> round<br/>work / context + <b>§ Drift check</b>"])
        WQ -->|context| CTX["<b>¶ On context</b>: reference only"]
    end
    subgraph WORK["steps/issue-intake-work.md (3.5k) (on work)"]
        SEED["<b>¶ Seed</b> → <b>¶ Drift</b> → <b>¶ Resume</b><br/>goto crystallize; fast path when Ready to propose + all agreed + clean"]
    end
    WQ -->|work| SEED
    subgraph COM["steps/common.md (10.8k) — stage 1"]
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
    subgraph POCE["steps/poc-entry.md (1.8k)"]
        GO(["<b>¶ Go/no-go (stop 1)</b><br/>run a POC?"])
    end
    GO -->|"no → next-step"| E2
    GO -.->|yes| C2
    subgraph POCL["steps/poc-lane.md (6.5k)"]
        C2(["<b>¶ Stop 2 — candidate list agreement</b><br/>C1..Cn"]) --> ISO["<b>¶ Reversible isolation</b><br/>worktree.js create (sibling worktree)"]
        ISO --> EX[["🔗 <b>¶ POC execution (pinned --no-specs profile)</b><br/>sai-direct-build-worker"]]
        EX --> V{"<b>¶ Verdict</b><br/>Cn wins / none"}
        V -->|"Cn wins"| M3(["<b>¶ Stop 3 — verdict menu</b><br/>Continue with Cn / Stay here"])
        M3 -->|"Stay here"| STAY["Keep discussing the verdict in the lane<br/>(nothing asked)"]
        M3 -->|"Continue with Cn"| DQ(["<b>¶ Destroy question (every lane exit)</b><br/>Destroy (worktree.js destroy) / Keep"])
        V -->|"none (no advancement option)"| DQN(["Destroy question"])
        DQN --> WAIT["Report what was learned, wait for instructions"]
    end
    MQ -->|next-step| E2
    DQ -->|Continue| E2
    subgraph RE["steps/review-edge-cases.md (2.6k) + list-writing.md (3.7k)"]
        E2["<b>¶ Edge-case review gate</b><br/>terminology, E list, lightweight probe"] --> E2Q(["<b>¶ Display and question</b><br/>confirm E1..En"])
    end
    E2Q --> PCC{"<b>¶ Presentation currency</b><br/>latest list includes every agreed change?"}
    PCC -->|no| E2
    PCC -->|yes| LST["<b>¶ List stages</b><br/>emit next-step (empty E: no question)"]
    LST --> I3
    subgraph ID["steps/implementation-details.md (1.3k) + list-writing.md (3.7k)"]
        I3["<b>¶ Implementation details stage</b><br/>I list, or proposed '- None'"] --> I3Q(["<b>¶ Display and question</b><br/>confirm I1..In"])
        I3Q --> LSS["<b>¶ Later native stage selector</b> (optional)"]
    end
    LSS -->|next-step| CR[["🔗 Crystallize (section 4)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class LSS lazy
    style INTAKE stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style WORK stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style POCE stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class EX subagent
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md)
> (POC execution, `--no-specs`) · [from-backlog](../skills/from-backlog.md) (one
> source of the issue that issue intake reads) ·
> [section 4](#4-crystallize)

## 4. Crystallize

**Prompts:** Always loaded: 50.8k; with every on-demand file: 56.7k.

```mermaid
flowchart TD
    E["Enter crystallize"] --> FP
    subgraph IIW["steps/issue-intake-work.md (3.5k)"]
        FP{"<b>¶ Resume</b><br/>ready_to_propose_form, all sections agreed from issue, no drift?"}
        FP -->|yes| FPS{"<b>¶ Fast path</b><br/>intake reading has change.name?"}
        FPS -->|no| FSA{"slicing assessment slices it?"}
        FSA -->|no| FNS["change.specs present, else ¶ No-specs question"]
        FPS -->|yes| FNS
        FNS --> CMP>"change-document.js compose"]
    end
    FSA -->|yes| OD
    subgraph CP["steps/crystallization-protocol.md (9.0k)"]
        OD{"<b>¶ Open decisions first</b><br/>undefined behaviors left?"}
        NS(["<b>¶ No-specs question</b><br/>only when no specs is recommended"])
        EO>"<b>¶ Explore origin</b><br/>change-telemetry.js explore-origin"]
        SH{"Shape"}
        ONE["<b>¶ Single change</b>"]
        SL["<b>¶ Sliced set</b>"]
        S0["<b>¶ Slice 0</b>"]
        CHK>"<b>¶ Crystallization-turn close › 1. Check</b><br/>change-document.js check-set --cwd"]
        HY{"check-set result"}
        PRE["<b>¶ Reference precheck</b><br/>missing → Creates: / replace / ask"]
        EM[("<b>2. Emit</b><br/>sai-state emit explore-slice@1 --document-file …")]
        PRINT["<b>3. Print</b>"]
        ROUTE["<b>4. Route</b><br/>next.follow → route-selector.md (32.1k)"]
    end
    FP -->|no| OD
    OD -->|yes| ODQ
    subgraph ODF["steps/open-decisions.md (2.4k)"]
        ODQ(["<b>¶ Questions</b>: one per decision"]) --> ODO["<b>¶ Outcomes</b>: Answered → Decisions<br/>Left open → Undecided:"]
    end
    OD -->|no| SA
    ODO --> SA
    subgraph SAF["steps/slicing-assessment.md (3.5k)"]
        SA{"<b>¶ Size judgment</b><br/>too big?"} --> FR{"<b>¶ Integration-point friction judgment</b><br/>hostile integration site?"}
        FR --> RT["<b>¶ Routing</b>"]
    end
    RT --> NS --> LG
    subgraph LGF["steps/crystallization-language-gates.md (2.7k)"]
        LG["<b>Crystallization language gate</b>"]
    end
    LG --> SH
    SH -->|"fits, no friction"| ONE
    SH -->|"fits, friction"| S0
    SH -->|too big| SL
    S0 --> SL
    ONE & SL --> EO --> CHK
    CMP --> CHK
    CMP -->|"compose, check-set, or emit rejected"| OD
    CHK --> HY
    HY -->|"flagged lines pending"| HJ["<b>¶ Hygiene</b><br/>block-hygiene-judgment.md (3.4k) verdicts file"] --> CHK
    HY -->|"missing references"| PRE --> CHK
    HY -->|"violation / invalid (≤ 2 retries)"| CHK
    HY -->|"ok"| EM
    EM --> PRINT --> ROUTE --> RS[["🔗 Route selection (section 5)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class HJ lazy
    style ODF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

- Why the fast path sits in `issue-intake-work.md`: **¶ Resume** alone decides it, and that file is already loaded in the intake turn.

> **Links:** [section 5](#5-route-selection)

## 5. Route selection

**Prompts:** Always loaded: 34.8k; with every on-demand file: 49.4k.

```mermaid
flowchart TD
    subgraph RSF["steps/route-selector.md (32.1k) (0k)"]
        PE{"<b>¶ Pending execution</b><br/>first pending slice parked?"}
        XC["<b>§ Expert checkpoint</b><br/>pending?"]
        XC -.->|pending| XCF
        XC -->|complete| PE
        PE -.->|parked Direct Build| PEX
        PE -->|no| AI>"🔗 <b>¶ Assignment inspection</b><br/>to-backlog.js inspect-assignment-set"]
        AI --> CS>"<b>Questions › 1. Backlog question</b><br/>change-document.js compare-set (published state)"]
        CS --> SB(["<b>§ Shared batch</b><br/>1. Backlog question · 2. Assignment question · 3. Route question"])
        SB --> PS{"backlog = publish-stop?"}
        PS -->|yes| PA{"<b>§ Publication approval</b> applies?<br/>publish and no auto_approve"}
        PA -->|yes| PAQ(["Publication approval<br/>confirm / edit / cancel"])
        PA -->|no| PUB["Publish approved backlog and transport origin on success"]
        PAQ -->|approved| PUB
        PAQ -->|cancel| PSC["<b>§ Publish and stop close</b><br/>report outcome, no route"]
        PUB --> PSC
        PS -->|no| ROUTE{"route answer?"}
        ROUTE -->|"Direct build (shared answers settled)"| BN["🔗 <b>§ Branch name and base preparation</b><br/>new-change-branch inspect"]
        BN --> DBB(["🔗 <b>§ Direct Build batch</b><br/>branch · preview if creating · PR/MR publication (to-pr.js target) · optional base · auto-continue"])
        DBB --> XL
        XR2 -->|Direct build| NEED{"New branch requested?"}
        NEED -->|no| REC
        NEED -->|yes| BI["🔗 <b>¶ Branch identity</b><br/>new-change-branch name with the real identity"]
        BI --> BCP["🔗 <b>§ Branch creation point</b><br/>new-change-branch (local)"]
        BCP --> REC[("<b>§ Direct Build batch</b><br/>branch-strategy · publication or publication-withhold · continuation")]
        REC --> RC[("explore-slice@1 intent=route-choice")]
        RC --> RST["<b>§ Route start</b><br/>§ Terminal close without the chain retirement"]
        RST --> DB[("explore-slice@1 intent=direct-build")]
        DB --> SEL[["🔗 steps/pipeline-direct-build.md (2.7k) (0k) (section 7)"]]
        ROUTE -->|"Plan / Parar"| XL{"<b>§ After the shared batch</b><br/>publish-continue still pending?"}
        XL -->|yes| PAQ3(["§ Publication approval<br/>auto-approve or confirm / edit / cancel"])
        XL -->|skip or settled| XR2{"route answer?"}
        PAQ3 -->|cancel| XR2
        PAQ3 -->|approved| AFTER["🔗 publication (to-backlog) · published state · origin transport"]
        AFTER -->|complete| XR2
        XR2 -->|Plan| MN["<b>§ Plan hand-off</b><br/>change-document.js plan-handoff"]
        XR2 -->|Parar| LV(["<b>§ Leave selector</b><br/>Stay · Pause · Close"])
        LV -->|Stay| ROUTE
        PSC --> TC["<b>§ Terminal close</b><br/>dispose explorers · subagent-reports.js close · retire chain"]
        MN --> TC
    end
    subgraph XCF["steps/expert-checkpoint.md (7.1k) (0k)"]
        X{"<b>1. The answer</b><br/>reuse mode or read expert.explore"}
        X -->|"unset / invalid / unreadable"| XQ(["<b>2. The question</b><br/>canonical Start set; repeat on cancel"])
        X -->|"auto / ask"| XR
        XQ -->|"auto / ask"| XR["🔗 <b>3. The product · 4. The pass</b><br/>sai-expert-worker"]
        XR -->|"unusable report"| XF(["Retry or decline"])
        XF -->|retry| XR
        XR --> XD{"<b>5. The decision</b><br/>auto decides · ask asks once if there is a correction"}
        XD --> XA["<b>6. The amendment · 7. Close</b><br/>§ Document amend procedure per kept correction"]
    end
    subgraph PEX["direct-build-resume.md (7.5k) (0k)"]
        PEQ(["<b>§ Pending execution</b><br/>resume · back to pending · restart · later item · remain stopped"])
    end
    MN -.->|Stored documents| PLAN[["🔗 section 6"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR subagent
    style XCF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style PEX stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

How the batches drive the skills and tools:

- **Expert checkpoint:** loaded on demand while pending, before the shared batch, on
  every route; the [sai-expert-worker](../workers/sai-expert-worker.md) reads the
  stored documents and returns corrected copies, amended through
  `stage-machine-documents.md` § Document amend procedure.
- **Before the shared batch:** one `to-backlog.js inspect-assignment-set` call over every
  linked issue of the stored documents ([to-backlog](../skills/to-backlog.md) tool) gives
  the assignment question's form; `change-document.js compare-set` decides the
  backlog omission against the published state, with typographic verdicts.
- **Before the Direct Build batch:** `new-change-branch` *Prepare for a caller* prepares
  candidate bases. In the batch, only a new branch calls `preview` with the display-only
  `<id>` placeholder while publication will supply the issue number; nothing is
  published or created. The shared batch asks the backlog question, and the
  Direct Build batch follows immediately for a valid `Direct build` route.
- **Publication approval:** after the shared batch for `publish-stop` and for
  non-Direct-build routes, or after the Direct Build batch answers for Direct
  build; the answer goes back as *Act on a supplied answer*, then
  `backlog-origin-transport.md` writes the issue URLs into the stored documents
  before the real branch name is resolved.
- **Direct Build batch PR/MR question:** `to-pr.js target` names the branch and remote,
  using the current branch for `No`/`none` and the quoted preview as
  `--pending-branch` otherwise; the set's answer (or its withhold) lives in
  `explore-slice@1` and the route later hands it to [to-pr](../skills/to-pr.md)
  with its `unattended.md` overlay (section 7).
- **After both batches:** [new-change-branch](../skills/new-change-branch.md) `name`
  resolves the real branch name with the actual identity, the branch is created,
  and the route starts without another question.

> **Links:** [to-backlog](../skills/to-backlog.md) ·
> [to-pr](../skills/to-pr.md) · [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [`/sai-plan`](sai-plan.md) (Plan hand-off) · routes → [section 6](#6-plan-hand-off),
> [section 7](#7-direct-build-route)

## 6. Plan hand-off

**Prompts:** Always loaded: 32.1k; with every on-demand file: 32.1k.

`steps/route-selector.md` § Plan hand-off. Explore prints one `/sai-plan` example
for the first slice, as `change-document.js plan-handoff` prints it from that slice's own
published, importable backlog URL or its intro placeholder, and ends the invocation. No worker, no branch, no wait.

```mermaid
sequenceDiagram
    participant E as explore session<br/>steps/route-selector.md (32.1k) (0k) § Plan hand-off
    participant U as user
    Note over E: export the first pending slice, run change-document.js plan-handoff
    alt form: url
        E->>U: /sai-plan <url>
    else form: placeholder
        E->>U: /sai-plan + intro placeholder (...)
        Note over U: replace the entire placeholder with the latest<br/>complete version of the slice, expert amendments included
    end
    E->>E: § Terminal close, end
    U->>U: run /sai-plan in another chat
```

> **Links:** [`/sai-plan`](sai-plan.md) · [sai-plan coordinator](../coordinators/sai-plan.md)

## 7. Direct Build route

**Prompts:** Always loaded: 63.2k; with every on-demand file: 63.2k.

`steps/pipeline-direct-build.md`. The explore session itself follows the
[Direct Build coordinator](../coordinators/explore-direct-build.md) card, with
the explore route's additions of `direct-build-explore.md` beside it.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> waiting: document emit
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
    subgraph PDB["steps/pipeline-direct-build.md (2.7k)"]
        DSP["<b>¶ Dispatch</b><br/>block --export of run.active"] --> OVL["direct-build-explore.md (6.4k)<br/>store, resume, export, backlog start,<br/>telemetry, publication, transition"]
        OVL --> CARD[["🔗 direct-build-coordinator.md (22.0k)"]]
        CARD -->|Build/Implement or Backfill converges| SME[("<b>¶ Slice-machine emits</b><br/>intent=complete")]
        SME --> CARD
        CARD -->|not clean, after the report; or abandon| PARK[("<b>¶ Slice-machine emits</b><br/>intent=fail / cancel → parked")]
        CARD -->|clean: § Close, after final commit and publication| SSC{"<b>¶ Slice transition</b><br/>archive complete: continuation?"}
        SSC -->|auto_continue| AC[("intent=auto-continue")]
        AC --> DSP
        SSC -->|set_complete| EXH["No selector: terminal report and navigation once"]
        SSC -->|route_choice| PICK[["route-selector.md (32.1k) (0k) § Shared batch"]]
    end
```

Beside the card, `direct-build-explore.md` assigns the linked issue at Step 1
(`steps/backlog-assignment.md`, drawn in the [Direct Build coordinator](../coordinators/explore-direct-build.md#21-backlog-assignment-step-1-explore-route); [to-backlog](../skills/to-backlog.md) tool) and
its § Close publishes when the set's answer is `yes`
(`sai/commands/build/publication.md` → [to-pr](../skills/to-pr.md) `unattended.md`).

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md)

## Load tree

Root: `commands/claude/sai-explore.md`, installed as `commands/sai-explore.md`. Always loaded: 53.3k; with every on-demand file: 98.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 24 nodes, 14 conditional, 4 skills, 0 unresolved, 98.6k chars
commands/sai-explore.md  (0.7k)
  [skill] fetch
  sai/commands/explore/body.md  (4.5k)
    sai/policies/public-chat.md  (4.4k)
    [skill] budget-explorer
    sai/commands/explore/instructions.md  (8.6k)
      sai/commands/explore/steps/common.md  (10.8k)
        ? sai/commands/explore/steps/issue-intake.md  (4.8k)
          ? sai/policies/tool-results.md  (3.0k)
          ? sai/commands/explore/steps/issue-intake-work.md  (3.5k)
        ? sai/commands/explore/steps/resume.md  (0.7k)
        ? sai/commands/explore/steps/stage-selectors.md  (1.1k)
        ? sai/commands/explore/steps/poc-entry.md  (1.8k)
        ? sai/commands/explore/steps/artifact-review-language-gate.md  (5.0k)
      sai/policies/stage-machine.md  (5.9k)
        sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/question-context.md  (2.0k)
    sai/policies/tool-resolution.md  (7.8k)
    sai/policies/chat-language.md  (3.1k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
    ? [skill] budget-executor
    ? sai/policies/investigation-batch.md  (2.7k)
    ? sai/policies/subagent-coordinator.md  (8.5k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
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
        N5["commands/explore/instructions.md (8.6k)<br/>explore contract, step loading"]
        N6["commands/explore/steps/common.md (10.8k)<br/>stage rules"]
        N14["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N15["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N16["policies/remember.md (2.8k)<br/>standing session rules"]
        N17["🔗 token-efficient-languages skill"]
        N18["policies/question-context.md (2.0k)<br/>question shape"]
        N19["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N20["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["commands/explore/steps/issue-intake.md (4.8k)<br/>issue intake"]
        N8["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N9["commands/explore/steps/issue-intake-work.md (3.5k)"]
        N10["commands/explore/steps/resume.md (0.7k)<br/>resume-explore"]
        N11["commands/explore/steps/stage-selectors.md (1.1k)<br/>native stage selectors"]
        N12["commands/explore/steps/poc-entry.md (1.8k)<br/>POC go/no-go"]
        N13["commands/explore/steps/artifact-review-language-gate.md (5.0k)"]
        N21["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N22["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N23["🔗 budget-executor skill"]
        N24["policies/investigation-batch.md (2.7k)<br/>command-runner batches before crystallization"]
        N25["policies/subagent-coordinator.md (8.5k)<br/>run, receive, and dispose workers"]
        N26["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N27["commands/explore/steps/issue-url-import.md (2.4k)<br/>issue URL import"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N5 --> N6
    N6 -.->|"an issue enters"| N7
    N7 -.->|"before reading a tool result"| N8
    N7 -.->|"on demand"| N9
    N6 -.->|"resume-explore"| N10
    N6 -.->|"maturity question selector"| N11
    N6 -.->|"POC trigger or poc-lane"| N12
    N6 -.->|"on demand"| N13
    N5 --> N14
    N14 --> N15
    N2 --> N16
    N16 --> N17
    N2 --> N18
    N2 --> N19
    N2 --> N20
    N2 -.->|"before an improvised hand-back"| N21
    N2 -.->|"a stop on an error"| N22
    N2 -.->|"on demand"| N23
    N2 -.->|"first command-runner dispatch"| N24
    N2 -.->|"live workers of a parked slice"| N25
    N25 -.->|"progress report to a step machine"| N26
    N2 -.->|"request is one https URL"| N27
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N10,N11,N12,N13,N21,N22,N23,N24,N25,N26,N27 lazy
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

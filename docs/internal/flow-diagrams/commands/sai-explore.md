# `/sai-explore`

| | |
|---|---|
| Kind | Command (main session is the coordinator) |
| Size | Always loaded: 54.6k; with every on-demand file: 90.0k. |
| Wrappers | `commands/claude/sai-explore.md`, `commands/opencode/sai-explore.md` |
| Card | `sai/commands/explore/body.md` → `sai/commands/explore/instructions.md` |
| Steps | `sai/commands/explore/steps/*.md` |
| State machines | `explore-idea@1`, `explore-slice@1` (`sai/policies/stage-machine*.md`) |
| User page | [`docs/commands/sai-explore.md`](../../../commands/sai-explore.md) |

## Role

A read-only thinking partner. The main session discusses an idea through four
stages, crystallizes it into one or more change documents stored in `sai-state`,
then lets the user pick a route: **Direct build** (hand-off to `/sai-direct-build` in a new
chat) or **Plan** (hand-off to `/sai-plan` in a new chat). The backlog question carries the
stop choices (**Do not publish and stop** ends the invocation without a route). It recommends
one of the two routes. It starts no route
and runs no worker.
Discovery research is delegated to `budget-explorer`; the session itself only
reads `openspec/`, its fetched cards, and machine state.

Each box opens with the title of the part of the card that owns it, marked as
the [legend](../README.md#diagram-legend) says: `§` heading, `¶` bold-lead paragraph, `N.` numbered step. The enclosing frame names the file.

## 1. Load

**Prompts:** Always loaded: 28.7k; with every on-demand file: 35.7k.

From the wrapper to the load receipt. Runs on every invocation, and again as a
*recovery load* on a turn that finds no receipt.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-explore.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope:<br/>command_name, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]]
    F --> BH
    subgraph BODY["sai/commands/explore/body.md (4.2k)"]
        BH["🔗 <b>§ Behaviors</b><br/>budget-explorer skill · research → budget-explorer<br/>explorers live until the hand-off or close"]
        BH --> LI["<b>§ Load instructions (in order)</b><br/>instructions.md (8.1k), remember.md (2.8k), question-context.md (2.0k),<br/>tool-resolution.md (7.8k)"]
        LI --> INV{"Invocation turn?"}
        INV -->|yes| SPR[("sai-state spawn --key &lt;stable-key&gt;<br/>--reset explore-idea@1 --reset explore-slice@1")]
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
    D2 -.->|imported| INTAKE[["🔗 steps/issue-intake.md (4.6k) (section 3)"]]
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

**Prompts:** Always loaded: 23.6k; with every on-demand file: 24.3k.

```mermaid
flowchart TD
    T["New turn"] --> S
    subgraph BODY["body.md (4.2k)"]
        S{"<b>§ Load receipt › ¶ Turn check</b><br/>run.exploration state"}
        S -->|active| R{"Receipt present?"}
        R -->|no| L["🔗 Recovery load (section 1, no resets)"]
    end
    S -->|paused / closed| NX["Not an explore turn:<br/>no contract, no load,<br/>except a resume request"]
    NX -.->|resume-explore| RES[["steps/resume.md (0.7k)<br/><b>§ Resume</b>: recovery load + intent=resume"]]
    R -->|yes| H
    L --> H
    subgraph INS["instructions.md (8.1k)"]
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
    subgraph COM["steps/common.md (11.3k)"]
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

**Prompts:** Always loaded: 11.3k; with every on-demand file: 11.3k.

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
    note right of explore_change: sai-state --help explore-idea@1 · steps/common.md (11.3k)
```

`goto target=<stage> reason=<user-request|correction>` moves anywhere backward;
forward only when every earlier section is `agreed` (`MISSING_PRECONDITIONS` →
`resume_at`). Source: `steps/common.md` **¶ Sections and `goto`**.

### 3.2 Decisions per stage

**Prompts:** Always loaded: 27.7k; with every on-demand file: 39.8k.

```mermaid
flowchart TD
    subgraph INTAKE["steps/issue-intake.md (4.6k) (when an issue enters: URL import or 4 of 6 issue headings)"]
        IR["<b>¶ Intake reading</b><br/>change-document.js sections"] --> PRE["<b>¶ Precheck</b><br/>when a section is seeded agreed"]
        PRE --> WQ(["<b>¶ Work question</b> round<br/>work / context + <b>§ Drift check</b>"])
        WQ -->|context| CTX["<b>¶ On context</b>: reference only"]
    end
    subgraph WORK["steps/issue-intake-work.md (3.4k) (on work)"]
        SEED["<b>¶ Seed</b> → <b>¶ Drift</b> → <b>¶ Resume</b><br/>goto crystallize; fast path when Ready to propose + all agreed + clean"]
    end
    WQ -->|work| SEED
    subgraph COM["steps/common.md (11.3k) — stage 1"]
        EC["<b>¶ Explore change stage</b><br/>open discovery"] --> AC{"<b>¶ Approach comparison</b><br/>several defensible approaches?"}
        EC -.->|"problem with a cause to correct"| RF["policies/code-quality-priority-stack.md (2.3k)<br/>recommend the root fix, name a workaround"]
        RF --> AC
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
    subgraph RE["steps/review-edge-cases.md (2.6k) + list-writing.md (6.2k)"]
        E2["<b>¶ Edge-case review gate</b><br/>terminology, E list, lightweight probe"] --> PCK["<b>¶ Path check</b><br/>expand abbreviated paths before display"] --> E2Q(["<b>¶ Display and question</b><br/>confirm E1..En"])
    end
    E2 -->|empty| LST
    E2Q --> PCC{"<b>¶ Presentation currency</b><br/>latest list includes every agreed change?"}
    PCC -->|no| E2
    PCC -->|yes| LST["<b>¶ List stages</b><br/>emit next-step (empty E: no question)"]
    LST --> I3
    subgraph ID["steps/implementation-details.md (1.3k) + list-writing.md (6.2k)"]
        I3["<b>¶ Implementation details stage</b><br/>I list, or proposed '- None'"] --> PCK2["<b>¶ Path check</b><br/>expand abbreviated paths before display"] --> I3Q(["<b>¶ Display and question</b><br/>confirm I1..In"])
        I3 -->|empty| I3Q
        I3Q -->|revision| I3
        I3Q --> LSS["<b>¶ Later native stage selector</b> (optional)"]
    end
    LSS -->|next-step| CR[["🔗 Crystallize (section 4)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class LSS,RF lazy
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

**Prompts:** Always loaded: 33.8k; with every on-demand file: 39.6k.

```mermaid
flowchart TD
    E["Enter crystallize"] --> FP
    subgraph IIW["steps/issue-intake-work.md (3.4k)"]
        FP{"<b>¶ Resume</b><br/>ready_to_propose_form, all sections agreed from issue, no drift?"}
        FP -->|yes| FPS{"<b>¶ Fast path</b><br/>intake reading has change.name?"}
        FPS -->|no| FSA{"slicing assessment slices it?"}
        FSA -->|no| FNS["change.specs present, else ¶ No-specs question"]
        FPS -->|yes| FNS
        FNS --> CMP>"change-document.js compose"]
    end
    FSA -->|yes| OD
    subgraph CP["steps/crystallization-protocol.md (9.6k)"]
        OD{"<b>¶ Open decisions first</b><br/>undefined behaviors left?"}
        NS(["<b>¶ No-specs question</b><br/>only when no specs is recommended"])
        EO>"<b>¶ Explore origin</b><br/>change-telemetry.js explore-origin"]
        SH{"Shape"}
        ONE["<b>¶ Single change</b>"]
        SL["<b>¶ Sliced set</b>"]
        S0["<b>¶ Slice 0</b>"]
        CHK>"<b>¶ Crystallization-turn close › 1. Check</b><br/>change-document.js check-set --cwd<br/>drop delivered blockers; report retained URLs and states"]
        HY{"check-set result"}
        PRE["<b>¶ Reference precheck</b><br/>Creates: first; paths → resolved / context / ask with candidates; recheck"]
        EM[("<b>2. Emit</b><br/>sai-state emit explore-slice@1 --document-file …")]
        ROUTE["<b>3. Route</b><br/>next.follow → route-selector.md (14.5k)"]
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
    EM --> ROUTE --> RS[["🔗 Route selection (section 5)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class HJ lazy
    style ODF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

- Why the fast path sits in `issue-intake-work.md`: **¶ Resume** alone decides it, and that file is already loaded in the intake turn.

> **Links:** [section 5](#5-route-selection)

## 5. Route selection

**Prompts:** Always loaded: 14.5k; with every on-demand file: 22.7k.

```mermaid
flowchart TD
    subgraph RSF["steps/route-selector.md (14.5k) (0k)"]
        XC["<b>§ Expert checkpoint</b><br/>pending?"]
        XC -.->|pending| XCF
        XC -->|complete| BQ(["<b>§ Backlog question</b><br/>Publish and continue · Publish and stop · Do not publish and continue · Do not publish and stop"])
        BQ --> PS{"backlog = publish-stop?"}
        PS -->|yes| PA{"<b>§ Publication approval</b> applies?<br/>publish and no auto_approve"}
        PA -->|yes| PAQ(["Publication approval<br/>confirm / edit / cancel"])
        PA -->|no| PUB["Publish approved backlog and transport origin on success"]
        PAQ -->|approved| PUB
        PAQ -->|cancel| PSC["<b>§ Publish and stop close</b><br/>report outcome, no route"]
        PUB --> PSC
        PS -->|no| SS{"backlog = skip-stop?"}
        SS -->|yes| TC
        SS -->|no| XL{"publish-continue?"}
        XL -->|yes| PAQ3(["§ Publication approval<br/>auto-approve or confirm / edit / cancel"])
        XL -->|skip| RQ
        PAQ3 -->|cancel| RQ
        PAQ3 -->|approved| AFTER["🔗 publication (to-backlog) · published state · origin transport"]
        AFTER -->|complete| RQ
        RQ(["<b>§ Route question</b><br/>Direct build · Plan<br/>one option marked (Recommended)"])
        RQ -->|"Direct build / Plan"| HO["<b>§ Hand-off</b><br/>route-choice · change-document.js plan-handoff --target"]
        PSC --> TC["<b>§ Terminal close</b><br/>dispose explorers · subagent-reports.js close · retire chain"]
        HO --> TC
    end
    subgraph XCF["steps/expert-checkpoint.md (8.2k) (0k)"]
        X{"<b>1. The answer</b><br/>reuse mode or read expert.explore"}
        X -->|"unset / invalid / unreadable"| XQ(["<b>2. The question</b><br/>canonical Start set; repeat on cancel"])
        X -->|"auto / ask"| XR
        XQ -->|"auto / ask"| XR["🔗 <b>3. The product · 4. The pass</b><br/>sai-expert-worker"]
        XR -->|"unusable report"| XF(["Retry or decline"])
        XF -->|retry| XR
        XF -->|decline| XO
        XR --> XD{"<b>5. The decision</b><br/>auto decides · ask asks once if there is a correction"}
        XD --> XA["<b>6. The amendment · 7. Close</b><br/>§ Document amend procedure per kept correction"]
        XA --> XO["<b>Output</b><br/>closing report, then each stored document prints"]
        X & XQ -->|"no"| XO
    end
    HO -.->|Stored documents| HAND[["🔗 section 6"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR subagent
    style XCF stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

How the questions drive the skills and tools:

- **Expert checkpoint:** loaded on demand while pending, on every route; its completion prints
  the stored documents, before the backlog question; the [sai-expert-worker](../workers/sai-expert-worker.md) reads the
  stored documents and returns corrected copies, amended through
  `stage-machine-documents.md` § Document amend procedure.
- **Publication approval:** after the backlog answer for `publish-stop` and
  `publish-continue`; the answer goes back as *Act on a supplied answer*, then
  `backlog-origin-transport.md` writes the issue URLs into the stored documents
  before the hand-off, so it can use the issue URL.
- **Route question:** shown only after the backlog answer is resolved and not
  `publish-stop` or `skip-stop`; the recommendation follows the criteria of the README route table.
  The branch, assignment, and PR/MR publication questions are not asked here: the
  printed command asks them.

> **Links:** [to-backlog](../skills/to-backlog.md) · [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [`/sai-plan`](sai-plan.md) · [`/sai-direct-build`](sai-direct-build.md) (hand-offs) ·
> hand-off → [section 6](#6-hand-off)

## 6. Hand-off

**Prompts:** Always loaded: 14.5k; with every on-demand file: 14.5k.

`steps/route-selector.md` § Hand-off. After `route-choice` is accepted (it rejects `BLOCKS_STALE`
while a stored document may be stale), Explore prints the example of the chosen route only, for the first slice, as one command ending in the inert
`(--unattended)` marker, as `change-document.js plan-handoff --target` prints it from that slice's own published,
importable backlog URL (or one intro placeholder), and ends the invocation.
No worker, no branch, no wait. With several slices the user repeats it per slice in a new chat.

```mermaid
sequenceDiagram
    participant E as explore session<br/>steps/route-selector.md (14.5k) (0k) § Hand-off
    participant U as user
    Note over E: emit route-choice, export the first pending slice,<br/>run change-document.js plan-handoff --target (chosen route only)<br/>Direct Build: add --placeholder if stale or unverified
    alt form: url
        E->>U: one command with the same URL, ending in (--unattended)
    else form: placeholder
        E->>U: one intro placeholder, (--unattended) on line one
        Note over U: replace the entire placeholder with the latest<br/>complete version of the slice, expert amendments included
    end
    E->>U: removing both parentheses makes the run unattended: can push and publish a draft (Plan) or ready request (Direct Build) by default
    E->>E: § Terminal close, end
    U->>U: run the command in another chat
```

> **Links:** [`/sai-plan`](sai-plan.md) · [sai-plan coordinator](../coordinators/sai-plan.md) ·
> [`/sai-direct-build`](sai-direct-build.md) · [Direct Build coordinator](../coordinators/direct-build-run.md)

## Load tree

Root: `commands/claude/sai-explore.md`, installed as `commands/sai-explore.md`. Always loaded: 54.6k; with every on-demand file: 90.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 24 nodes, 13 conditional, 4 skills, 0 unresolved, 89.9k chars
commands/sai-explore.md  (0.7k)
  [skill] fetch
  sai/commands/explore/body.md  (4.2k)
    sai/policies/public-chat.md  (4.4k)
    [skill] budget-explorer
    sai/commands/explore/instructions.md  (8.1k)
      sai/commands/explore/steps/common.md  (11.3k)
        ? sai/commands/explore/steps/issue-intake.md  (4.6k)
          ? sai/policies/tool-results.md  (3.2k)
          ? sai/commands/explore/steps/issue-intake-work.md  (3.4k)
        ? sai/commands/explore/steps/resume.md  (0.7k)
        ? sai/commands/explore/steps/stage-selectors.md  (1.1k)
        ? sai/policies/code-quality-priority-stack.md  (2.3k)
        ? sai/commands/explore/steps/poc-entry.md  (1.8k)
        ? sai/commands/explore/steps/artifact-review-language-gate.md  (5.0k)
      sai/policies/stage-machine.md  (5.9k)
        sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/question-context.md  (2.0k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/chat-language.md  (3.1k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
    ? [skill] budget-executor
    ? sai/policies/investigation-batch.md  (2.7k)
    ? sai/commands/explore/steps/issue-url-import.md  (2.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-explore.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/explore/body.md (4.2k)<br/>explore card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["🔗 budget-explorer skill"]
        N5["commands/explore/instructions.md (8.1k)<br/>explore contract, step loading"]
        N6["commands/explore/steps/common.md (11.3k)<br/>stage rules"]
        N15["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N16["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N17["policies/remember.md (2.8k)<br/>standing session rules"]
        N18["🔗 token-efficient-languages skill"]
        N19["policies/question-context.md (2.0k)<br/>question shape"]
        N20["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N21["policies/tool-source.md (1.6k)"]
        N22["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["commands/explore/steps/issue-intake.md (4.6k)<br/>issue intake"]
        N8["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N9["commands/explore/steps/issue-intake-work.md (3.4k)"]
        N10["commands/explore/steps/resume.md (0.7k)<br/>resume-explore"]
        N11["commands/explore/steps/stage-selectors.md (1.1k)<br/>native stage selectors"]
        N12["policies/code-quality-priority-stack.md (2.3k)<br/>quality rule priority"]
        N13["commands/explore/steps/poc-entry.md (1.8k)<br/>POC go/no-go"]
        N14["commands/explore/steps/artifact-review-language-gate.md (5.0k)"]
        N23["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N24["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N25["🔗 budget-executor skill"]
        N26["policies/investigation-batch.md (2.7k)<br/>command-runner batches before crystallization"]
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
    N6 -.->|"on demand"| N12
    N6 -.->|"POC trigger or poc-lane"| N13
    N6 -.->|"on demand"| N14
    N5 --> N15
    N15 --> N16
    N2 --> N17
    N17 --> N18
    N2 --> N19
    N2 --> N20
    N20 --> N21
    N2 --> N22
    N2 -.->|"before an improvised hand-back"| N23
    N2 -.->|"a stop on an error"| N24
    N2 -.->|"on demand"| N25
    N2 -.->|"first command-runner dispatch"| N26
    N2 -.->|"request is one https URL"| N27
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N10,N11,N12,N13,N14,N23,N24,N25,N26,N27 lazy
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
| Direct Build coordinator | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |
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

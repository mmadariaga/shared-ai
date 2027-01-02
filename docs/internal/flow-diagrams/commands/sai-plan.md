# `/sai-plan`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 57.1k; with every on-demand file: 199.4k. |
| Wrappers | `commands/claude/sai-plan.md`, `commands/opencode/sai-plan.md` |
| Card | `sai/commands/plan/coordinator.md` → [`/sai-plan` coordinator](../coordinators/sai-plan.md) |
| Satellites | `sai/commands/plan/issue-import.md`, `publication.md`, `cycle.md` |
| State machines | `plan-run@1` (key `plan-{name}`), `spec-steps@1`, `design-steps@1`, `red-steps@1` |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Plans one change in one run, from a change document, a stored document
reference, a change name, or a backlog issue URL. The main session follows the
coordinator card and speaks to the user. Explore's **Plan** hand-off prints a
`/sai-plan` example to run in another chat.

## 1. Invocation and input

**Prompts:** Always loaded: 35.5k; with every on-demand file: 39.1k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-plan.md (0.8k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name plan, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> PRE
    PRE["🔗 <b>Preamble and § Goal</b><br/>policies/public-chat.md (4.4k) · policies/tool-resolution.md (8.0k) ·<br/>plan/cycle.md (10.8k) ·<br/>policies/chat-language.md (3.1k)"] --> S1
    subgraph ST["plan/coordinator.md (8.5k) › § Start"]
        S1["<b>1. Separate the input</b><br/>pasted document (from # title to end) ·<br/>primary input · options · feedback (verbatim)"]
        S1 --> S2>"<b>2. Classify it</b><br/>invocation.js plan -- &lt;options + primary input&gt;"]
        S2 -->|"misread word"| S1
        S2 -->|"ok: false"| BAD["message (end, nothing written)"]
        S2 --> IN{"form?"}
        IN -->|"pasted · reference · name"| INP["<b>4. The run's input</b><br/>change name + document? + feedback?<br/>+ what the change holds"]
        IN -->|url| IMP
    end
    IMP --> D1
    subgraph II["plan/issue-import.md (3.7k)"]
        D1>"§ Import<br/>issue-import.js plan --reference &lt;url&gt;<br/>detect · read · check · compose · verify"] --> D2["print display_lines"]
        D2 -->|"status: composed"| RES["§ Result<br/>change_name · document_file · hash"]
        D2 -->|"any other status"| REF["end before any worker"]
    end
    RES --> INP
    INP --> S5[["plan coordinator § Start 5–6 → § Segments:<br/>spec, design, plan stage (its section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style II stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

The arguments and the primary input go through `invocation.js`; the pasted
document and the feedback never reach a command line. Feedback, a change name
alone, and existing or partial artifacts all lead to the same path.

A URL needs an issue whose Maturity is `Ready to propose`: anything less is
refused with a hint to run `/sai-explore {url}` first.

> **Links:** [plan coordinator](../coordinators/sai-plan.md) ·
> [plan segment cycle](../coordinators/plan-cycle.md) ·
> [fetch](../skills/fetch.md) · [from-backlog](../skills/from-backlog.md)
> (provider registry, no skill flow) · [`/sai-explore`](sai-explore.md) (where an
> immature issue goes)

## 2. Questions before the first worker

**Prompts:** Always loaded: 23.6k; with every on-demand file: 37.4k.

All start-up questions come in one round after the spec segment's document
validation and before the first worker (`start-round.md`). A new change asks the
branch question in any input form; only the URL form asks the assignment question.
The expert and publication questions appear only when no flag or setting answers them.

```mermaid
flowchart TD
    OPEN[["🔗 Start 5: plan-open<br/>plan/cycle.md (10.8k) § Run state"]]
    OPEN -->|"cannot open safely"| STOP["Explain the cause and stop"]
    OPEN -->|"fresh / recovered"| FB["Replace or remove feedback.md for this invocation"]
    FB --> ESC["Resolve any pending escalation separately"] --> V[["🔗 spec/coordinator.md (5.5k) Start 1-3: validate the document before dispatch"]]
    V -->|refused| VSTOP["Stop before any question"]
    V -->|"no document"| ROUND
    V -->|"accepted"| GATE{"Depends on / Blocked by:<br/>undelivered prerequisites?"}
    GATE -->|"unattended, stop or dismissal"| HALT["Report blockers and stop before branch, repository write or worker"]
    GATE -->|"none or Continue"| ROUND
    subgraph RND["plan/coordinator.md (8.5k) › § Start round"]
        ROUND(["Start round: start-round.md (8.4k)<br/>gather branch, bases, assignees, settings · no write"])
        ROUND --> BQ{"Branch question?<br/>new change, any form, attached HEAD"}
        BQ -->|yes| BASEQ["Base and type answers, conditional on yes"]
        BQ -->|no| ASGQ
        BASEQ --> ASGQ{"Assignment question?<br/>URL form, not the sole assignee"}
        ASGQ --> ANSQ["Expert and publication questions<br/>only when no flag or setting answers them"]
    end
    ANSQ --> REC[("Record answers in plan-run@1 and start-round.json")]
    REC --> APPLY["After the round: branch create (failure stops), publication authorization, assignment apply"]
    APPLY --> SEG[["plan coordinator § Segments → § Plan stage → § Close"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class V,ROUND lazy
```

Under `--unattended`, `unattended-run.md` loads right after the verdict of
`invocation.js` and no Start round runs. A fresh issue URL run follows
`issue-import.md` § Unattended (keep or create the change branch, never assign);
any other fresh input keeps the current branch. Both then run the Start check below,
the expert and publication answers resolve to their defaults, and a pending
escalation stops the run.

**Start check** (`unattended-run.md` § Start check), before any worker:

```mermaid
flowchart TD
    subgraph UR["unattended-run.md (4.3k) › § Start check"]
        CK>"🔗 1. new-change-branch.js upstream<br/>create or keep: fetch the upstream remote, compare, move nothing"]
        CK --> SV[("2. Save the result, notices and pending update<br/>in start-round.json (/sai-plan only)")]
        SV -->|"new branch"| NB["3. create from the returned base<br/>only behind: upstream commit · otherwise: local HEAD"]
        SV -->|"kept branch, pending: true"| FF>"4. upstream fast-forward<br/>refused: stay on the local HEAD"]
        SV -->|"kept branch, nothing pending"| RP
        NB --> RP["5. base.txt holds the new base (/sai-plan only) ·<br/>notices go to the closing report"]
        FF --> RP
    end
    RS["Resumed /sai-plan run"] -.->|"only an update recorded as pending"| FF
```

**¶ No answer is a no:** a run that fails, stops, or ends on an unanswered
escalation publishes nothing.

> **Links:** [plan coordinator](../coordinators/sai-plan.md) ·
> [plan segment cycle](../coordinators/plan-cycle.md) ·
> [spec segment](../coordinators/plan-spec-segment.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [to-backlog](../skills/to-backlog.md) (`inspect-assignment`, `apply-assignment`, tool only) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## 3. Run and close

**Prompts:** Always loaded: 142.2k; with every on-demand file: 142.2k.

The main session runs the coordinator's
[segments and plan stage](../coordinators/sai-plan.md#3-segments-and-plan-stage),
reports segment transitions, and escalates worker questions it cannot settle
through the native picker.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-plan<br/>plan/coordinator.md (8.5k)<br/>plan/cycle.md (10.8k)
    box rgba(37,99,235,0.12) Subagents
        participant S as sai-1-spec-proposal-worker<br/>spec/worker.md (6.4k)
        participant D as sai-2-design-worker<br/>design/worker.md (5.6k)
        participant R as sai-2-red-worker<br/>design/red-worker.md (8.5k)
        participant X as sai-expert-worker<br/>expert/worker.md (10.6k)
    end
    U->>C: /sai-plan <document | name | URL>
    C->>C: plan-open → fresh or recovered
    Note over C: Spec: spec/coordinator.md (5.5k), policies/remember.md (2.8k), policies/stage-machine-steps.md (3.6k),<br/>policies/stage-machine.md (5.9k), policies/issue-format.md (11.7k) and policies/change-document-format.md (9.6k) with a document, bindings/spec-worker.md (1.8k)
    C->>C: spec segment validates the document
    C->>U: one Start round of pending branch, base, type, assignment, expert and publication questions
    U-->>C: answers
    Note over C: proof: plan/validation.md (8.0k)
    C->>S: Spec brief template with active step and run inputs
    S-->>C: Spec artifacts and proof
    opt Any producer (Spec, Design, RED, Expert): completed report without receipts, its step has checks
        C->>S: Open the proof channel if needed, request the receipts once from the same producer
        S-->>C: Receipts
        C->>C: Run each check still without a receipt, record the reason in receipt-gaps.md
    end
    C->>C: Dispose Spec
    Note over C: Design: design/coordinator.md (16.1k), bindings/design-worker.md (1.8k)
    C->>D: same feedback and verified research
    D-->>C: design + verified Test Command + proof, then dispose
    Note over C: bindings/design-red-worker.md (1.8k) for all plans
    C->>R: verified command, scenarios and decisions
    R-->>C: applicable tests and stubs, tasks and report facts
    C->>C: build from Plan RED report and gate inputs, review, approve
    C->>R: approved checks
    R-->>C: current proof
    opt Tested steps
        C->>C: Verify acceptance and write back
    end
    Note over C: plan stage: plan/stage.md (4.6k)
    alt Expert no
        C->>R: Integrated validation after applicable write-back
        R-->>C: Final proof, then dispose RED at Design close
    else Expert auto or ask
        Note over C: auto or ask: policies/expert.md (10.0k), bindings/expert-worker.md (1.8k)
        C->>C: Dispose RED at Design close, then T1 if needed
        C->>X: Review whole plan, then use allowed delta from T1
        X-->>C: Corrections and proof
        opt Corrections
            C->>D: Fresh design worker, one consolidated change list
            D-->>C: Accept or reject per item
            opt Objections
                C->>X: One response to objections
            end
        end
        C->>C: Verify scope after each intervention and final proof
        opt Failed final checks
            C->>X: Up to three verification corrections with test-change relay to Design
        end
        opt Ask with verified corrections
            C->>U: Keep or revert the set? Recommended option and reason
            U-->>C: Decision, reverify after a revert
        end
    end
    opt Verified and resolved
        C->>C: Final local commit if needed
    end
    Note over C: close: policies/change-telemetry.md (3.8k)
    C->>C: Telemetry with the run's outcome
    opt Completed and publication yes
        Note over C: publication yes: plan/publication.md (3.0k) and the to-pr skill
        C->>C: Authorized draft publication
    end
    C->>C: plan-close by outcome
    C-->>U: status → Next step (completion only: Build ending in (--unattended), inert until both parentheses are removed, then push and ready request by default), final state and action
```

> **Links:** [`/sai-plan` coordinator](../coordinators/sai-plan.md) ·
> [spec segment](../coordinators/plan-spec-segment.md) ·
> [design segment](../coordinators/plan-design-segment.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](sai-build.md)

## Load tree

Root: `commands/claude/sai-plan.md`, installed as `commands/sai-plan.md`. Always loaded: 57.1k; with every on-demand file: 199.4k.

Raw `fetch.js` output:

```text
graph: 1 entries, 38 nodes, 30 conditional, 4 skills, 0 unresolved, 199.1k chars
commands/sai-plan.md  (0.8k)
  [skill] fetch
  sai/commands/plan/coordinator.md  (8.5k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (8.0k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/commands/plan/cycle.md  (10.8k)
      sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/commands/plan/validation.md  (8.0k)
    sai/policies/chat-language.md  (3.1k)
    sai/policies/start-round.md  (8.4k)
      sai/policies/question-rounds.md  (2.4k)
    ? sai/policies/unattended-run.md  (4.3k)
    ? sai/commands/plan/issue-import.md  (3.7k)
      ? [skill] safe-operations
    ? sai/policies/blocked-by.md  (3.4k)
    ? sai/policies/expert.md  (10.0k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
        ? sai/policies/subagent-coordinator.md  (10.3k)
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
    ? sai/commands/design/coordinator.md  (16.1k)
      ? sai/orchestration/workers/bindings/design-worker.md  (1.8k)
      ? sai/orchestration/workers/bindings/design-red-worker.md  (1.8k)
      ? sai/policies/context-rotation.md  (3.9k)
    ? sai/commands/plan/stage.md  (4.6k)
    ? sai/policies/change-telemetry.md  (3.8k)
    ? sai/commands/plan/publication.md  (3.0k)
    ? sai/policies/implementation-closing-report.md  (5.3k)
```

```mermaid
flowchart LR
    N0["commands/sai-plan.md (0.8k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/plan/coordinator.md (8.5k)<br/>plan card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (8.0k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/tool-source.md (1.6k)"]
        N7["🔗 commands/plan/cycle.md (10.8k)<br/>segment cycle"]
        N8["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N10["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N11["policies/start-round.md (8.4k)<br/>one start-up question round"]
        N12["policies/question-rounds.md (2.4k)"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N9["commands/plan/validation.md (8.0k)<br/>validation ownership and proof"]
        N13["policies/unattended-run.md (4.3k)"]
        N14["commands/plan/issue-import.md (3.7k)<br/>issue URL import"]
        N15["🔗 safe-operations skill"]
        N16["policies/blocked-by.md (3.4k)"]
        N17["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N18["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N19["policies/subagent-coordinator.md (10.3k)<br/>run, receive, and dispose workers"]
        N20["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N21["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N22["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N23["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N24["🔗 commands/spec/coordinator.md (5.5k)<br/>spec segment"]
        N25["policies/remember.md (2.8k)<br/>standing session rules"]
        N26["🔗 token-efficient-languages skill"]
        N27["🔗 budget skill"]
        N28["policies/issue-format.md (11.7k)<br/>backlog issue format"]
        N29["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N30["policies/change-document-format.md (9.6k)<br/>change document format"]
        N31["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N32["policies/stage-machine-documents.md (4.5k)<br/>document emit and export"]
        N33["🔗 orchestration/workers/bindings/spec-worker.md (1.8k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N34["🔗 commands/design/coordinator.md (16.1k)<br/>design segment"]
        N35["🔗 orchestration/workers/bindings/design-worker.md (1.8k)<br/>binding: creates sai-2-design-worker"]
        N36["🔗 orchestration/workers/bindings/design-red-worker.md (1.8k)<br/>binding: creates sai-2-red-worker"]
        N37["policies/context-rotation.md (3.9k)"]
        N38["commands/plan/stage.md (4.6k)<br/>expert and final Plan commit"]
        N39["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N40["commands/plan/publication.md (3.0k)<br/>draft PR publication"]
        N41["policies/implementation-closing-report.md (5.3k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N4 --> N6
    N2 --> N7
    N7 --> N8
    N7 -.->|"prepare or accept Plan proof"| N9
    N2 --> N10
    N2 --> N11
    N11 --> N12
    N2 -.->|"on demand"| N13
    N2 -.->|"request is one https URL"| N14
    N14 -.->|"on demand"| N15
    N2 -.->|"on demand"| N16
    N2 -.->|"expert agent answer, plan stage"| N17
    N17 --> N18
    N18 --> N19
    N19 -.->|"progress report to a step machine"| N20
    N20 --> N21
    N18 -.->|"route query answers opencode"| N22
    N2 -.->|"when publication choice or target needs it"| N23
    N2 -.->|"spec segment runs"| N24
    N24 --> N25
    N25 --> N26
    N24 --> N27
    N24 --> N28
    N28 -.->|"before reading a tool result"| N29
    N28 -.->|"compose, amend, or verify a change document"| N30
    N30 -.->|"a check flags a line"| N31
    N31 -.->|"document registration, amendment, or export"| N32
    N24 --> N33
    N2 -.->|"design segment starts"| N34
    N34 --> N35
    N34 --> N36
    N34 --> N37
    N2 -.->|"both segments completed"| N38
    N2 -.->|"close"| N39
    N2 -.->|"answer yes, both segments done"| N40
    N2 -.->|"on demand"| N41
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N9,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](../coordinators/plan-cycle.md) ·
> [plan-design-segment](../coordinators/plan-design-segment.md) ·
> [plan-spec-segment](../coordinators/plan-spec-segment.md) ·
> [sai-plan](../coordinators/sai-plan.md) ·
> [publication-answer](../shared/publication-answer.md) ·
> [budget](../skills/budget.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

Index of every node this page cites; each section also links its own at its foot.

| Node | Page |
|---|---|
| `/sai-plan` coordinator (the card) | [coordinators/sai-plan.md](../coordinators/sai-plan.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](../coordinators/plan-cycle.md) |
| Publication answer | [shared/publication-answer.md](../shared/publication-answer.md) |
| Spec segment, design segment | [plan-spec-segment.md](../coordinators/plan-spec-segment.md) · [plan-design-segment.md](../coordinators/plan-design-segment.md) |
| Plan workers | [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) · [sai-2-design-worker](../workers/sai-2-design-worker.md) · [sai-2-red-worker](../workers/sai-2-red-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| fetch, from-backlog, to-backlog, to-pr, new-change-branch | [fetch](../skills/fetch.md) · [from-backlog](../skills/from-backlog.md) · [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) · [new-change-branch](../skills/new-change-branch.md) |
| `/sai-explore` | [commands/sai-explore.md](sai-explore.md) |
| `/sai-build` (build hint target) | [commands/sai-build.md](sai-build.md) |

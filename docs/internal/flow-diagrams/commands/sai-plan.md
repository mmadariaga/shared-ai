# `/sai-plan`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 42.7k; with every on-demand file: 163.9k. |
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

**Prompts:** Always loaded: 33.6k; with every on-demand file: 37.3k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-plan.md (0.8k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name plan, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> PRE
    PRE["🔗 <b>Preamble and § Goal</b><br/>policies/public-chat.md (4.4k) · policies/tool-resolution.md (7.8k) ·<br/>plan/cycle.md (10.6k) ·<br/>policies/chat-language.md (3.1k)"] --> S1
    subgraph ST["plan/coordinator.md (6.9k) › § Start"]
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

**Prompts:** Always loaded: 17.5k; with every on-demand file: 39.1k.

Every start question comes before the first worker. URL start-up questions
require a successful import and a fresh run; feedback after the URL preserves
that origin. The publication answer waits for the spec segment's document
validation.

```mermaid
flowchart TD
    OPEN[["🔗 Start 5: plan-open<br/>plan/cycle.md (10.6k) § Run state"]]
    OPEN -->|"cannot open safely"| STOP["Explain the cause and stop"]
    OPEN -->|"fresh / recovered"| FB["Replace or remove feedback.md for this invocation"]
    FB --> URLQ{"Fresh run with URL origin?"}
    URLQ -->|yes| ATT
    URLQ -->|no| V
    subgraph SU["plan/issue-import.md (3.7k) › § Start-up questions"]
        ATT{"HEAD attached?"} -->|yes| SUQ
        ATT -->|no| INS
        SUQ(["¶ Branch<br/>Create and switch branch / Keep current branch"])
        SUQ -->|yes| NCB[["🔗 new-change-branch<br/>verified create SHA → base.txt on success"]]
        SUQ -->|"no / cancel"| INS
        NCB --> INS>"inspect-assignment {provider, reference}<br/>(one issue, provider from the import)"]
        INS -->|"sole self-assignee / inspection fails"| V
        INS --> ASG(["¶ Assignment<br/>Assign yourself or replace the named assignees? Yes / No"])
        ASG -->|yes| BIS>"apply-assignment<br/>assign or replace, recheck, verify<br/>ask → this question again"]
    end
    ASG -->|"no / cancel"| V
    BIS --> V
    V[["🔗 spec/coordinator.md (5.3k) Start: validate the document before dispatch"]]
    V --> ER
    subgraph ANS["plan/coordinator.md (6.9k)"]
        ER["§ Expert agent answer<br/>use the expert at the end? no / auto / ask<br/>expert.md (9.7k) § The answer"]
        ER -.-> PUB[["🔗 § Publication answer<br/>publication-answer.md (2.9k) · one authorization-target lookup when needed<br/>Publish draft plan / Do not publish"]]
        PUB --> REC[("Record resolved answer in plan-run@1")]
    end
    REC --> SEG[["plan coordinator<br/>§ Segments → § Plan stage → § Close (its section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class V,ER,PUB lazy
    style SU stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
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

**Prompts:** Always loaded: 129.5k; with every on-demand file: 129.5k.

The main session runs the coordinator's
[segments and plan stage](../coordinators/sai-plan.md#3-segments-and-plan-stage),
reports segment transitions, and escalates worker questions it cannot settle
through the native picker.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-plan<br/>plan/coordinator.md (6.9k)<br/>plan/cycle.md (10.6k)
    box rgba(37,99,235,0.12) Subagents
        participant S as sai-1-spec-proposal-worker<br/>spec/worker.md (6.4k)
        participant D as sai-2-design-worker<br/>design/worker.md (5.7k)
        participant R as sai-2-red-worker<br/>design/red-worker.md (5.6k)
        participant X as sai-expert-worker<br/>expert/worker.md (10.2k)
    end
    U->>C: /sai-plan <document | name | URL>
    C->>C: plan-open → fresh or recovered
    C->>U: branch and assignment choices (fresh URL run only)
    U-->>C: answers
    Note over C: Spec: spec/coordinator.md (5.3k), policies/remember.md (2.8k), policies/stage-machine-steps.md (3.6k),<br/>policies/stage-machine.md (5.9k), policies/issue-format.md (11.7k) and policies/change-document-format.md (7.9k) with a document, bindings/spec-worker.md (1.8k)
    C->>C: spec segment validates the document
    C->>U: expert and publication questions (only unresolved ones)
    U-->>C: answers
    Note over C: proof: plan/validation.md (6.0k)
    C->>S: Spec brief template with active step and run inputs
    S-->>C: Spec artifacts and proof, then dispose Spec
    Note over C: Design: design/coordinator.md (12.4k), bindings/design-worker.md (1.8k)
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
        Note over C: auto or ask: policies/expert.md (9.7k), bindings/expert-worker.md (1.8k)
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
    C-->>U: status → Next step (Build hint only on completion), final state and action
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

Root: `commands/claude/sai-plan.md`, installed as `commands/sai-plan.md`. Always loaded: 42.7k; with every on-demand file: 163.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 32 nodes, 27 conditional, 4 skills, 0 unresolved, 164.0k chars
commands/sai-plan.md  (0.8k)
  [skill] fetch
  sai/commands/plan/coordinator.md  (6.9k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/commands/plan/cycle.md  (10.6k)
      sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/commands/plan/validation.md  (6.0k)
    sai/policies/chat-language.md  (3.1k)
    ? sai/commands/plan/issue-import.md  (3.7k)
      ? [skill] safe-operations
    ? sai/policies/expert.md  (9.7k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
        ? sai/policies/subagent-coordinator.md  (10.1k)
          ? sai/policies/stage-machine-steps.md  (3.6k)
            ? sai/policies/stage-machine.md  (5.9k)
        ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/policies/publication-answer.md  (2.9k)
    ? sai/commands/spec/coordinator.md  (5.3k)
      ? sai/policies/remember.md  (2.8k)
        ? [skill] token-efficient-languages
      ? [skill] budget
      ? sai/policies/issue-format.md  (11.7k)
        ? sai/policies/tool-results.md  (3.2k)
        ? sai/policies/change-document-format.md  (7.9k)
          ? sai/policies/block-hygiene-judgment.md  (3.4k)
            ? sai/policies/stage-machine-documents.md  (4.3k)
      ? sai/orchestration/workers/bindings/spec-worker.md  (1.8k)
    ? sai/commands/design/coordinator.md  (12.4k)
      ? sai/orchestration/workers/bindings/design-worker.md  (1.8k)
      ? sai/orchestration/workers/bindings/design-red-worker.md  (1.8k)
    ? sai/commands/plan/stage.md  (4.6k)
    ? sai/policies/change-telemetry.md  (3.8k)
    ? sai/commands/plan/publication.md  (3.0k)
    ? sai/policies/implementation-closing-report.md  (4.6k)
```

```mermaid
flowchart LR
    N0["commands/sai-plan.md (0.8k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/plan/coordinator.md (6.9k)<br/>plan card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["🔗 commands/plan/cycle.md (10.6k)<br/>segment cycle"]
        N7["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N9["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["commands/plan/validation.md (6.0k)<br/>validation ownership and proof"]
        N10["commands/plan/issue-import.md (3.7k)<br/>issue URL import"]
        N11["🔗 safe-operations skill"]
        N12["policies/expert.md (9.7k)<br/>expert checkpoint"]
        N13["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N14["policies/subagent-coordinator.md (10.1k)<br/>run, receive, and dispose workers"]
        N15["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N16["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N17["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N18["🔗 policies/publication-answer.md (2.9k)<br/>publication choice and target authorization"]
        N19["🔗 commands/spec/coordinator.md (5.3k)<br/>spec segment"]
        N20["policies/remember.md (2.8k)<br/>standing session rules"]
        N21["🔗 token-efficient-languages skill"]
        N22["🔗 budget skill"]
        N23["policies/issue-format.md (11.7k)<br/>backlog issue format"]
        N24["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N25["policies/change-document-format.md (7.9k)<br/>change document format"]
        N26["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N27["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N28["🔗 orchestration/workers/bindings/spec-worker.md (1.8k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N29["🔗 commands/design/coordinator.md (12.4k)<br/>design segment"]
        N30["🔗 orchestration/workers/bindings/design-worker.md (1.8k)<br/>binding: creates sai-2-design-worker"]
        N31["🔗 orchestration/workers/bindings/design-red-worker.md (1.8k)<br/>binding: creates sai-2-red-worker"]
        N32["commands/plan/stage.md (4.6k)<br/>expert and final Plan commit"]
        N33["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N34["commands/plan/publication.md (3.0k)<br/>draft PR publication"]
        N35["policies/implementation-closing-report.md (4.6k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N6 --> N7
    N6 -.->|"prepare or accept Plan proof"| N8
    N2 --> N9
    N2 -.->|"request is one https URL"| N10
    N10 -.->|"on demand"| N11
    N2 -.->|"expert agent answer, plan stage"| N12
    N12 --> N13
    N13 --> N14
    N14 -.->|"progress report to a step machine"| N15
    N15 --> N16
    N13 -.->|"route query answers opencode"| N17
    N2 -.->|"when publication choice or target needs it"| N18
    N2 -.->|"spec segment runs"| N19
    N19 --> N20
    N20 --> N21
    N19 --> N22
    N19 --> N23
    N23 -.->|"before reading a tool result"| N24
    N23 -.->|"compose, amend, or verify a change document"| N25
    N25 -.->|"a check flags a line"| N26
    N26 -.->|"document registration, amendment, or export"| N27
    N19 --> N28
    N2 -.->|"design segment starts"| N29
    N29 --> N30
    N29 --> N31
    N2 -.->|"both segments completed"| N32
    N2 -.->|"close"| N33
    N2 -.->|"answer yes, both segments done"| N34
    N2 -.->|"on demand"| N35
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35 lazy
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

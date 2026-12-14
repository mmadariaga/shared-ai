# `/sai-plan`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 90.0k; with every on-demand file: 237.5k. |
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

**Prompts:** Always loaded: 62.2k; with every on-demand file: 65.1k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-plan.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name plan, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> PRE
    PRE["🔗 <b>Preamble and § Goal</b><br/>policies/public-chat.md (4.4k) · policies/tool-resolution.md (7.7k) ·<br/>policies/cache-warming.md (25.1k) · plan/cycle.md (14.1k) ·<br/>policies/chat-language.md (3.0k)"] --> S1
    subgraph ST["plan/coordinator.md (7.0k) › § Start"]
        S1["<b>1. Separate the input</b><br/>pasted document (from # title to end) ·<br/>primary input · options · feedback (verbatim)"]
        S1 --> S2>"<b>2. Classify it</b><br/>invocation.js plan -- &lt;options + primary input&gt;"]
        S2 -->|"misread word"| S1
        S2 -->|"ok: false"| BAD["message (end, nothing written)"]
        S2 --> IN{"form?"}
        IN -->|"pasted · reference · name"| INP["<b>4. The run's input</b><br/>change name + document? + feedback?<br/>+ what the change holds"]
        IN -->|url| IMP
    end
    IMP --> D1
    subgraph II["plan/issue-import.md (2.9k)"]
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

**Prompts:** Always loaded: 21.2k; with every on-demand file: 43.7k.

Every start question comes before the first worker. URL start-up questions
require a successful import and a fresh run; feedback after the URL preserves
that origin. The publication answer waits for the spec segment's document
validation.

```mermaid
flowchart TD
    OPEN[["🔗 Start 5: plan-open<br/>plan/cycle.md (14.1k) § Run state"]]
    OPEN -->|"cannot open safely"| STOP["Explain the cause and stop"]
    OPEN -->|"fresh / recovered"| FB["Replace or remove feedback.md for this invocation"]
    FB --> URLQ{"Fresh run with URL origin?"}
    URLQ -->|yes| ATT
    URLQ -->|no| V
    subgraph SU["plan/issue-import.md (2.9k) › § Start-up questions"]
        ATT{"HEAD attached?"} -->|yes| SUQ
        ATT -->|no| INS
        SUQ(["¶ Branch<br/>Create and switch branch / Keep current branch"])
        SUQ -->|yes| NCB[["🔗 new-change-branch<br/>verified create SHA → base.txt on success"]]
        SUQ -->|"no / cancel"| INS
        NCB --> INS>"inspect-assignment {provider, reference}<br/>(one issue, provider from the import)"]
        INS -->|"sole self-assignee / inspection fails"| V
        INS --> ASG(["¶ Assignment<br/>Assign yourself or replace the named assignees? Yes / No"])
        ASG -.->|yes| BIS[["🔗 backlog-implementation-start<br/>¶ Advance approval, recheck, and verify"]]
    end
    ASG -->|"no / cancel"| V
    BIS --> V
    V[["🔗 spec/coordinator.md (6.3k) Start: validate the document before dispatch"]]
    V --> ER
    subgraph ANS["plan/coordinator.md (7.0k)"]
        ER["§ Expert agent answer<br/>use the expert at the end? no / auto / ask<br/>expert.md (10.3k) § The answer"]
        ER -.-> PUB[["🔗 § Publication answer<br/>publication-answer.md (3.0k) § Resolve the answer<br/>Publish draft plan / Do not publish"]]
        PUB --> REC[("Record resolved answer in plan-run@1")]
    end
    REC --> SEG[["plan coordinator<br/>§ Segments → § Plan stage → § Close (its section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class BIS,V,ER,PUB lazy
    style SU stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

**¶ No answer is a no:** a run that fails, stops, or ends on an unanswered
escalation publishes nothing.

> **Links:** [plan coordinator](../coordinators/sai-plan.md) ·
> [plan segment cycle](../coordinators/plan-cycle.md) ·
> [spec segment](../coordinators/plan-spec-segment.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [backlog implementation start](../shared/backlog-implementation-start.md) ·
> [to-backlog](../skills/to-backlog.md) (`inspect-assignment`, tool only) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## 3. Run and close

**Prompts:** Always loaded: 49.1k; with every on-demand file: 49.1k.

The main session runs the coordinator's
[segments and plan stage](../coordinators/sai-plan.md#3-segments-and-plan-stage),
reports segment transitions, and escalates worker questions it cannot settle
through the native picker.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-plan<br/>plan/coordinator.md (7.0k)<br/>plan/cycle.md (14.1k)
    box rgba(37,99,235,0.12) Subagents
        participant S as sai-1-spec-proposal-worker<br/>spec/worker.md (7.8k)
        participant D as sai-2-design-worker<br/>design/worker.md (5.9k)
        participant R as sai-2-red-worker<br/>design/red-worker.md (4.6k)
        participant X as sai-expert-worker<br/>expert/worker.md (9.6k)
    end
    U->>C: /sai-plan <document | name | URL>
    C->>C: plan-open → fresh or recovered
    C->>U: branch and assignment choices (fresh URL run only)
    U-->>C: answers
    C->>C: spec segment validates the document
    C->>U: expert and publication questions (only unresolved ones)
    U-->>C: answers
    C->>S: spec segment (pointers, reports)
    S-->>C: Spec artifacts and proof, then dispose Spec
    C->>D: same feedback and verified research
    D-->>C: design + tasks + proof
    opt Scenario-bearing steps
        C->>R: plan tests and stubs
        R-->>C: test facts and proof
        C->>C: Verify acceptance and write back
    end
    alt Expert no
        C->>D: Integrated validation after applicable write-back
        D-->>C: Final proof, then dispose Design and RED at Design close
    else Expert auto or ask
        C->>C: Dispose RED at Design close, then T1 if needed
        C->>X: Review whole plan, then use allowed delta from T1
        X-->>C: Corrections and proof
        opt Corrections
            C->>D: One consolidated change list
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
        C->>C: Final local commit if needed, telemetry, authorized publication
    end
    C->>C: plan-close by outcome
    C-->>U: One report, bare /sai-build hint only on success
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

Root: `commands/claude/sai-plan.md`, installed as `commands/sai-plan.md`. Always loaded: 90.0k; with every on-demand file: 237.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 33 nodes, 26 conditional, 4 skills, 0 unresolved, 237.5k chars
commands/sai-plan.md  (0.7k)
  [skill] fetch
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
    N0["commands/sai-plan.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/plan/coordinator.md (7.0k)<br/>plan card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/cache-warming.md (25.1k)<br/>prompt-cache warming"]
        N7["🔗 commands/plan/cycle.md (14.1k)<br/>segment cycle"]
        N8["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N9["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N11["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["commands/plan/validation.md (4.4k)<br/>validation ownership and proof"]
        N12["commands/plan/issue-import.md (2.9k)<br/>issue URL import"]
        N13["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N14["🔗 safe-operations skill"]
        N15["policies/expert.md (10.3k)<br/>expert checkpoint"]
        N16["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N17["policies/worker-lifecycle.md (17.0k)<br/>dispose workers and helpers"]
        N18["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N19["🔗 policies/publication-answer.md (3.0k)<br/>publication choice and target authorization"]
        N20["🔗 commands/spec/coordinator.md (6.3k)<br/>spec segment"]
        N21["policies/remember.md (2.8k)<br/>standing session rules"]
        N22["🔗 token-efficient-languages skill"]
        N23["🔗 budget skill"]
        N24["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N25["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N26["policies/issue-format.md (17.9k)<br/>change document format"]
        N27["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N28["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N29["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N30["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N31["🔗 commands/design/coordinator.md (10.3k)<br/>design segment"]
        N32["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N33["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
        N34["commands/plan/stage.md (4.8k)<br/>expert and final Plan commit"]
        N35["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N36["commands/plan/publication.md (4.0k)<br/>draft PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N7 --> N9
    N7 -.->|"prepare or accept Plan proof"| N10
    N2 --> N11
    N2 -.->|"request is one https URL"| N12
    N12 -.->|"yes to assignment or replacement"| N13
    N12 -.->|"on demand"| N14
    N2 -.->|"expert agent answer, plan stage"| N15
    N15 --> N16
    N16 --> N17
    N16 -.->|"route query answers opencode"| N18
    N2 -.->|"before resolving the publication answer"| N19
    N2 -.->|"spec segment runs"| N20
    N20 --> N21
    N21 --> N22
    N20 --> N23
    N20 --> N24
    N24 --> N25
    N20 --> N26
    N26 -.->|"before reading a tool result"| N27
    N26 -.->|"on demand"| N28
    N28 -.->|"document registration, amendment, or export"| N29
    N20 --> N30
    N2 -.->|"design segment starts"| N31
    N31 --> N32
    N31 --> N33
    N2 -.->|"both segments completed"| N34
    N2 -.->|"close"| N35
    N2 -.->|"answer yes, both segments done"| N36
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](../coordinators/plan-cycle.md) ·
> [plan-design-segment](../coordinators/plan-design-segment.md) ·
> [plan-spec-segment](../coordinators/plan-spec-segment.md) ·
> [sai-plan](../coordinators/sai-plan.md) ·
> [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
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

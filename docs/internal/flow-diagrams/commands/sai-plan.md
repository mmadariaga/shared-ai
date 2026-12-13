# `/sai-plan`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 110.6k; with every on-demand file: 253.8k. |
| Wrappers | `commands/claude/sai-plan.md`, `commands/opencode/sai-plan.md` |
| Card | `sai/commands/plan/coordinator.md` → [`/sai-plan` coordinator](../coordinators/sai-plan.md) |
| Satellites | `sai/commands/plan/issue-import.md`, `publication.md`, `cycle.md` |
| State machines | `plan-run@1` (key `plan-{name}`), `spec-steps@1`, `design-steps@1`, `red-steps@1` |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Plans one change in one run, from a change document, a stored document
reference, an existing change name, or a backlog issue URL. Standalone, the
main session follows the coordinator card itself and is the only voice to the
user. The explore **Plan** hand-off prints a `/sai-plan` example for another chat;
the standalone contract is on the
[coordinator page](../coordinators/sai-plan.md#1-modes). This page covers what
only the standalone command does.

## 1. Invocation and input

**Prompts:** Always loaded: 22.8k; with every on-demand file: 26.6k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-plan.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name plan, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["plan/coordinator.md (22.1k) › § Start"]
        S1["<b>1. Separate the input</b><br/>pasted document (from # title to end) ·<br/>primary input · options · feedback (verbatim)"]
        S1 --> S2>"<b>2. Classify it</b><br/>invocation.js plan -- &lt;options + primary input&gt;"]
        S2 -->|"misread word"| S1
        S2 -->|"ok: false"| BAD["message (end, nothing written)"]
        S2 --> IN{"form?"}
        IN -->|"pasted · reference · name"| INP["<b>4. The run's input</b><br/>change name + document? + feedback?<br/>+ what the change holds"]
        IN -->|url| IMP
    end
    IMP --> D1
    subgraph II["plan/issue-import.md (3.8k)"]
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
> [fetch](../skills/fetch.md) · [from-backlog](../skills/from-backlog.md)
> (provider registry, no skill flow) · [`/sai-explore`](sai-explore.md) (where an
> immature issue goes)

## 2. Questions before the first worker

**Prompts:** Always loaded: 25.9k; with every on-demand file: 25.9k.

Standalone is the only mode that asks at the start. Every start question comes
before the first worker; after it, only the `ask` answer adds one question in
the plan stage (keep or revert a disagreement left after the third round), and
force majeure escalates.

```mermaid
flowchart TD
    OPEN[("🔗 Start 5: open the run plan-{name}<br/>(plan-cycle § Run state)")]
    OPEN --> RESUME{"Interrupted run found?"}
    RESUME -->|yes| RSM[["🔗 plan-cycle § Resuming<br/>(keeps base, commits, and answers; an unrecorded answer is resolved below)"]]
    RSM --> ER
    RESUME -->|no| URLQ{"Fresh run from a URL?"}
    URLQ -->|yes| SUQ
    URLQ -->|no| ER
    subgraph SU["plan/issue-import.md (3.8k) › § Start-up questions"]
        SUQ(["¶ Branch<br/>Create and switch branch / Keep current branch"])
        SUQ -->|yes| NCB[["🔗 new-change-branch<br/>→ base.txt rewritten"]]
        SUQ -->|no| ASG
        NCB --> ASG(["¶ Assignment<br/>assign / keep / replace / skip"])
        ASG -.->|"assign / replace"| BIS[["🔗 backlog-implementation-start<br/>¶ Advance approval"]]
    end
    ASG --> ER
    BIS --> ER
    subgraph ANS["plan/coordinator.md (22.1k)"]
        ER{"§ Expert agent answer<br/>expert value → recorded → expert.plan"}
        ER -->|unresolved| ERQ(["Start question<br/>(expert § The answer)<br/>No / auto / ask"])
        ER --> PA
        ERQ --> PA{"§ Publication answer<br/>publish value → recorded → pr.publishAfterRun"}
        PA -->|unresolved| PQ(["¶ The question<br/>Publish a draft PR/MR of the plan … ?"])
        PA --> REC[("plan-run@1 kind=publication")]
        PQ --> REC
    end
    RSM --> SEG
    REC --> SEG[["plan coordinator<br/>§ Segments → § Plan stage → § Close (its section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class BIS,ER lazy
```

**¶ No answer is a no:** a run that fails, stops, or ends on an unanswered
escalation publishes nothing.

> **Links:** [plan coordinator](../coordinators/sai-plan.md) ·
> [plan segment cycle](../coordinators/plan-cycle.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [backlog implementation start](../shared/backlog-implementation-start.md) ·
> [to-backlog](../skills/to-backlog.md) (`inspect-assignment`, tool only) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## 3. Run and close

**Prompts:** Always loaded: 69.3k; with every on-demand file: 69.3k.

The run itself is the coordinator's, identical in both modes:
[segments and plan stage](../coordinators/sai-plan.md#3-segments-and-plan-stage).
What changes standalone:

| Point | Standalone `/sai-plan` | Subagent mode (`/sai-explore`) |
|---|---|---|
| Worker questions the run cannot settle | Escalated to the user through the picker | `needs_input` report to the route |
| Segment transitions | Printed reports | `progress-sai-1.yaml`, `progress-sai-2.yaml` |
| Expert agent | `no` / `auto` / `ask` | only `auto` runs |
| Publication | `plan/publication.md` → [to-pr](../skills/to-pr.md) § 5 when the answer is `yes` | Same, with the set's answer |
| Last line | ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name} {build_publish}` in a new chat when ready.`` | Same line inside `closing_report` |

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-plan<br/>plan/coordinator.md (22.1k)<br/>plan/cycle.md (19.9k)
    box rgba(37,99,235,0.12) Subagents
        participant S as sai-1-spec-proposal-worker<br/>spec/worker.md (7.8k)
        participant D as sai-2-design-worker<br/>design/worker.md (5.8k)
        participant R as sai-2-red-worker<br/>design/red-worker.md (4.5k)
        participant X as expert agenter<br/>expert/worker.md (9.2k)
    end
    U->>C: /sai-plan <document | name | URL>
    C->>U: start-up, expert agent, publication questions (only unresolved ones)
    U-->>C: answers
    C->>S: spec segment (pointers, reports)
    S-->>C: proposal.md + specs/
    C->>D: design segment
    D-->>C: design.md + tasks.md
    C->>R: plan tests and stubs
    R-->>C: plan_tests
    C->>C: T1 temporary commit
    opt answer auto / ask
        loop ≤ 3 feedback rounds
            C->>X: review the whole plan (later passes: the diff from T1)
            X-->>C: corrections
            C->>C: out-of-path check
            C->>D: change list
            D-->>C: accept / reject
        end
        C->>U: under ask, a disagreement left: keep or revert?
        C->>C: T2 temporary commit (when the expert changed plan paths)
    end
    C->>C: final verification (failure: expert correction rounds under auto / ask)
    C->>C: final commit → telemetry → publication
    C-->>U: reports + Plan done … /sai-build …
```

> **Links:** [`/sai-plan` coordinator](../coordinators/sai-plan.md) ·
> [spec segment](../coordinators/plan-spec-segment.md) ·
> [design segment](../coordinators/plan-design-segment.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [to-pr](../skills/to-pr.md) · [`/sai-build`](sai-build.md)

## Load tree

Root: `commands/claude/sai-plan.md`, installed as `commands/sai-plan.md`. Always loaded: 110.6k; with every on-demand file: 253.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 30 nodes, 23 conditional, 4 skills, 0 unresolved, 253.8k chars
commands/sai-plan.md  (0.7k)
  [skill] fetch
  sai/commands/plan/coordinator.md  (22.1k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (7.7k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/cache-warming.md  (24.8k)
    sai/commands/plan/cycle.md  (19.9k)
      sai/policies/obstacle-escalation.md  (6.4k)
      sai/policies/worker-report-receiver.md  (18.9k)
    sai/policies/chat-language.md  (3.0k)
    ? sai/commands/plan/issue-import.md  (3.8k)
      ? sai/policies/backlog-implementation-start.md  (11.5k)
    ? sai/policies/expert.md  (10.5k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
        ? sai/policies/worker-lifecycle.md  (17.1k)
        ? sai/policies/opencode-dispatch.md  (6.7k)
    ? sai/commands/spec/coordinator.md  (7.6k)
      ? sai/policies/remember.md  (2.8k)
        ? [skill] token-efficient-languages
      ? [skill] safe-operations
      ? [skill] budget
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/issue-format.md  (17.9k)
        ? sai/policies/tool-results.md  (3.0k)
        ? sai/policies/block-hygiene-judgment.md  (3.4k)
          ? sai/policies/stage-machine-documents.md  (4.3k)
      ? sai/orchestration/workers/bindings/spec-worker.md  (2.6k)
    ? sai/commands/design/coordinator.md  (14.7k)
      ? sai/orchestration/workers/bindings/design-worker.md  (2.6k)
      ? sai/orchestration/workers/bindings/design-red-worker.md  (2.6k)
    ? sai/policies/change-telemetry.md  (15.0k)
    ? sai/commands/plan/publication.md  (5.0k)
```

```mermaid
flowchart LR
    N0["commands/sai-plan.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/plan/coordinator.md (22.1k)<br/>plan card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/cache-warming.md (24.8k)<br/>prompt-cache warming"]
        N7["🔗 commands/plan/cycle.md (19.9k)<br/>segment cycle"]
        N8["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N9["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N10["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N11["commands/plan/issue-import.md (3.8k)<br/>issue URL import"]
        N12["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N13["policies/expert.md (10.5k)<br/>expert checkpoint"]
        N14["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N15["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N16["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N17["🔗 commands/spec/coordinator.md (7.6k)<br/>spec segment"]
        N18["policies/remember.md (2.8k)<br/>standing session rules"]
        N19["🔗 token-efficient-languages skill"]
        N20["🔗 safe-operations skill"]
        N21["🔗 budget skill"]
        N22["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N23["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N24["policies/issue-format.md (17.9k)<br/>change document format"]
        N25["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N26["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N27["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N28["🔗 orchestration/workers/bindings/spec-worker.md (2.6k)<br/>binding: creates sai-1-spec-proposal-worker"]
        N29["🔗 commands/design/coordinator.md (14.7k)<br/>design segment"]
        N30["🔗 orchestration/workers/bindings/design-worker.md (2.6k)<br/>binding: creates sai-2-design-worker"]
        N31["🔗 orchestration/workers/bindings/design-red-worker.md (2.6k)<br/>binding: creates sai-2-red-worker"]
        N32["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N33["commands/plan/publication.md (5.0k)<br/>draft PR publication"]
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
    N2 --> N10
    N2 -.->|"request is one https URL"| N11
    N11 -.->|"assign or replace answer"| N12
    N2 -.->|"expert agent answer, plan stage"| N13
    N13 --> N14
    N14 --> N15
    N14 -.->|"route query answers opencode"| N16
    N2 -.->|"spec segment runs"| N17
    N17 --> N18
    N18 --> N19
    N17 --> N20
    N17 --> N21
    N17 --> N22
    N22 --> N23
    N17 --> N24
    N24 -.->|"before reading a tool result"| N25
    N24 -.->|"on demand"| N26
    N26 -.->|"document registration, amendment, or export"| N27
    N17 --> N28
    N2 -.->|"design segment starts"| N29
    N29 --> N30
    N29 --> N31
    N2 -.->|"close"| N32
    N2 -.->|"answer yes, both segments done"| N33
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [plan-cycle](../coordinators/plan-cycle.md) ·
> [plan-design-segment](../coordinators/plan-design-segment.md) ·
> [plan-spec-segment](../coordinators/plan-spec-segment.md) ·
> [sai-plan](../coordinators/sai-plan.md) ·
> [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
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
| Spec segment, design segment | [plan-spec-segment.md](../coordinators/plan-spec-segment.md) · [plan-design-segment.md](../coordinators/plan-design-segment.md) |
| Plan workers | [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) · [sai-2-design-worker](../workers/sai-2-design-worker.md) · [sai-2-red-worker](../workers/sai-2-red-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| fetch, from-backlog, to-backlog, to-pr, new-change-branch | [fetch](../skills/fetch.md) · [from-backlog](../skills/from-backlog.md) · [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) · [new-change-branch](../skills/new-change-branch.md) |
| `/sai-explore` | [commands/sai-explore.md](sai-explore.md) |
| `/sai-build` (build hint target) | [commands/sai-build.md](sai-build.md) |

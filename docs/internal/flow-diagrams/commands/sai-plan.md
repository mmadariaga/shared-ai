# `/sai-plan`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Wrappers | `commands/claude/sai-plan.md`, `commands/opencode/sai-plan.md` |
| Card | `sai/commands/plan/coordinator.md` → [`/sai-plan` coordinator](../coordinators/sai-plan.md) |
| Satellites | `sai/commands/plan/issue-import.md`, `publication.md`, `cycle.md` |
| State machines | `plan-run@1` (key `plan-{name}`), `spec-steps@1`, `design-steps@1`, `red-steps@1` |
| User page | [`docs/commands/sai-plan.md`](../../../commands/sai-plan.md) |

## Role

Plans one change in one run, from a change document, a stored document
reference, an existing change name, or a backlog issue URL. Standalone, the
main session follows the coordinator card itself and is the only voice to the
user. The same card also runs as the `sai-plan-coordinator` subagent of the
`/sai-explore` Plan - Unattended route; that mode is on the
[coordinator page](../coordinators/sai-plan.md#1-modes). This page covers what
only the standalone command does.

## 1. Invocation and input

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-plan.md"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name plan, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["plan/coordinator.md › § Start"]
        S1["1. Drop --fast-track / --supervised<br/>reject --overview-lang · take --publish,<br/>--build-publish, --expert-review"]
        S1 --> IN{"Input form?"}
        IN -->|"pasted document"| DOC["Change document"]
        IN -->|"--document-file + --document-hash"| DOC
        IN -->|"change name"| NAME["Existing change"]
        IN -->|"exactly one https URL"| IMP
        IN -->|"other token with ://"| BAD["Cannot start /sai-plan … (end)"]
    end
    IMP --> D1
    subgraph II["plan/issue-import.md"]
        D1["<b>1. Directory</b><br/>transfer.js open"] --> D2["<b>2. Request</b>"]
        D2 --> D3>"🔗 <b>3. Import</b><br/>issue-import.js plan &lt;from-backlog registry&gt;<br/>detect · read · check · compose · verify"]
        D3 --> D4{"<b>4. Outcome</b><br/>status"}
        D4 -->|composed| RES["§ Result<br/>--document-file &lt;dir&gt;/document.md"]
        D4 -->|refused| REF["§ Refusal messages<br/>not-issue · closed · parent · not-ready ·<br/>no-change-name · missing-references · …"]
    end
    RES --> DOC
    DOC & NAME --> S3[["🔗 sai-plan-coordinator § Start 3:<br/>which segments run (its section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style II stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

A URL needs an issue whose Maturity is `Ready to propose`: anything less is
refused with a hint to run `/sai-explore {url}` first.

> **Links:** [sai-plan-coordinator](../coordinators/sai-plan.md) ·
> [fetch](../skills/fetch.md) · [from-backlog](../skills/from-backlog.md)
> (provider registry, no skill flow) · [`/sai-explore`](sai-explore.md) (where an
> immature issue goes)

## 2. Questions before the first worker

Standalone is the only mode that asks. Every question comes before the first
worker, so nothing after it waits for a human except force majeure.

```mermaid
flowchart TD
    OPEN[("🔗 Start 4: open the run plan-{name}<br/>(plan-cycle § Run state)")]
    OPEN --> RESUME{"Interrupted run found?"}
    RESUME -->|yes| RSM[["🔗 plan-cycle § Resuming<br/>(recorded answers reused, nothing asked)"]]
    RESUME -->|no| URLQ{"Fresh run from a URL?"}
    URLQ -->|yes| SUQ
    URLQ -->|no| ER
    subgraph SU["plan/issue-import.md › § Start-up questions"]
        SUQ(["¶ Branch<br/>Create and switch branch / Keep current branch"])
        SUQ -->|yes| NCB[["🔗 new-change-branch<br/>→ base.txt rewritten"]]
        SUQ -->|no| ASG
        NCB --> ASG(["¶ Assignment<br/>assign / keep / replace / skip"])
        ASG -.->|"assign / replace"| BIS[["backlog-implementation-start<br/>¶ Advance approval"]]
    end
    ASG --> ER
    BIS --> ER
    subgraph ANS["plan/coordinator.md"]
        ER{"§ Expert review answer<br/>--expert-review → recorded → expertReview.plan"}
        ER -->|unresolved| ERQ(["Start question<br/>(adversarial-expert-review § The answer)<br/>No / auto / ask"])
        ER --> PA
        ERQ --> PA{"§ Publication answer<br/>--publish → recorded → pr.publishAfterRun"}
        PA -->|unresolved| PQ(["¶ The question<br/>Publish a draft PR/MR of the plan … ?"])
        PA --> REC[("plan-run@1 kind=publication")]
        PQ --> REC
    end
    RSM --> SEG
    REC --> SEG[["🔗 sai-plan-coordinator<br/>§ Segments → § Plan stage → § Close (its section 3)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class BIS,ER lazy
```

**¶ No answer is a no:** a run that fails, stops, or ends on an unanswered
escalation publishes nothing.

> **Links:** [sai-plan-coordinator](../coordinators/sai-plan.md) ·
> [plan segment cycle](../coordinators/plan-cycle.md) ·
> [new-change-branch](../skills/new-change-branch.md) ·
> [to-backlog](../skills/to-backlog.md) (`inspect-assignment`, tool only) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md)

## 3. Run and close

The run itself is the coordinator's, identical in both modes:
[segments and plan stage](../coordinators/sai-plan.md#3-segments-and-plan-stage).
What changes standalone:

| Point | Standalone `/sai-plan` | Subagent mode (`/sai-explore`) |
|---|---|---|
| Worker questions the run cannot settle | Escalated to the user through the picker | `needs_input` report to the route |
| Segment transitions | Printed reports | `progress-sai-1.yaml`, `progress-sai-2.yaml` |
| Expert review | `no` / `auto` / `ask` | only `auto` runs |
| Publication | `plan/publication.md` → [to-pr](../skills/to-pr.md) § 5 when the answer is `yes` | Same, with the set's answer |
| Last line | ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name} {build_publish}` in a new chat when ready.`` | Same line inside `closing_report` |

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-plan (coordinator card)
    participant S as sai-1-spec-proposal-worker
    participant D as sai-2-design-worker
    participant R as sai-2-red-worker
    participant X as expert reviewer
    U->>C: /sai-plan <document | name | URL>
    C->>U: start-up, expert review, publication questions (only unresolved ones)
    U-->>C: answers
    C->>S: spec segment (pointers, reports)
    S-->>C: proposal.md + specs/
    C->>D: design segment
    D-->>C: design.md + tasks.md
    C->>R: plan tests and stubs
    R-->>C: plan_tests
    C->>C: T1 temporary commit
    opt answer auto / ask
        C->>X: review the whole plan
        X-->>C: corrections
        C->>D: change list (accept / reject)
    end
    C->>C: final verification → final commit → telemetry → publication
    C-->>U: reports + Plan done … /sai-build …
```

> **Links:** [`/sai-plan` coordinator](../coordinators/sai-plan.md) ·
> [spec segment](../coordinators/plan-spec-segment.md) ·
> [design segment](../coordinators/plan-design-segment.md) ·
> [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) ·
> [sai-2-design-worker](../workers/sai-2-design-worker.md) ·
> [sai-2-red-worker](../workers/sai-2-red-worker.md) ·
> [to-pr](../skills/to-pr.md) · `/sai-build` *(not yet diagrammed)*

## Load tree

The wrapper fetches only the coordinator card: its tree is on the
[coordinator page](../coordinators/sai-plan.md#load-tree).

## Links

Index of every node this page cites; each section also links its own at its foot.

| Node | Page |
|---|---|
| `/sai-plan` coordinator (the card) | [coordinators/sai-plan.md](../coordinators/sai-plan.md) |
| Plan segment cycle | [coordinators/plan-cycle.md](../coordinators/plan-cycle.md) |
| Spec segment, design segment | [plan-spec-segment.md](../coordinators/plan-spec-segment.md) · [plan-design-segment.md](../coordinators/plan-design-segment.md) |
| Plan workers | [sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md) · [sai-2-design-worker](../workers/sai-2-design-worker.md) · [sai-2-red-worker](../workers/sai-2-red-worker.md) |
| `sai-adversarial-expert-review-worker` | [workers/sai-adversarial-expert-review-worker.md](../workers/sai-adversarial-expert-review-worker.md) |
| fetch, from-backlog, to-backlog, to-pr, new-change-branch | [fetch](../skills/fetch.md) · [from-backlog](../skills/from-backlog.md) · [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) · [new-change-branch](../skills/new-change-branch.md) |
| `/sai-explore` | [commands/sai-explore.md](sai-explore.md) |
| `/sai-build` (build hint target) | *(not yet diagrammed)* |

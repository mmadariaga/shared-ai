# `/sai-direct-build`

| | |
|---|---|
| Kind | Command (main session follows its card, then the Direct Build card) |
| Size | Always loaded: 92.6k; with every on-demand file: 160.6k. |
| Wrappers | `commands/claude/sai-direct-build.md`, `commands/opencode/sai-direct-build.md` |
| Card | `sai/commands/direct-build/coordinator.md` (the document provider) |
| Run | `sai/commands/explore/direct-build-coordinator.md` → [Direct Build coordinator](../coordinators/explore-direct-build.md) |
| State | conversation only: no `sai-state` store, no `direct-build-run@1`, no resume |
| User page | [`docs/commands/sai-direct-build.md`](../../../commands/sai-direct-build.md) |

## Role

Runs the route-neutral Direct Build card for one stored change document,
headless: no route picker, no slice machine, no publication, and none of the
explore route's additions (`direct-build-explore.md`). Its own card verifies the
document and reads its change name in one `invocation.js` call, resolves the
expert agent answer, and owns the close; the Direct Build card does the run. It
ends with `Direct build done.` only after a clean archive and a confirmed final
commit, so a caller can tell a completed run from an escalated one.

## 1. Invocation and Start

**Prompts:** Always loaded: 3.4k; with every on-demand file: 3.4k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-direct-build.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name direct-build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["direct-build/coordinator.md (2.7k) › § Start"]
        S1>"1. invocation.js direct-build<br/>--expert + exactly one --document-file and --document-hash;<br/>verifies the file and reads its kebab-case Change name"]
        S1 -->|"ok: false (bad arguments, does not verify, no kebab-case Change name)"| E1["message (end, nothing written)"]
        S1 --> S2{"2. Expert agent answer<br/>--expert → prepare reads expert.build → Start question (card Start 3b)"}
        S2 -.->|"neither answers"| Q(["expert ¶ The Start question<br/>No / auto / ask"])
        S2 -->|"no question tool"| E3["Cannot start … no expert agent answer (end)"]
    end
    S2 & Q --> RUN[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class Q lazy
```

Nothing is written and no worker exists before step 2 resolves the answer. A
dismissed question is `no`.

> **Links:** [fetch](../skills/fetch.md) · [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 24.7k; with every on-demand file: 24.7k.

```mermaid
flowchart TD
    subgraph TR["direct-build/coordinator.md (2.7k) › § The run"]
        R["🔗 Fetch explore/direct-build-coordinator.md (21.9k)<br/>Start's verified pair as its document provider, change_name as the change;<br/>under ask, a dismissed reconciliation keeps no correction"]
    end
    R --> DB[["Direct Build card: Start 1–4, The run steps 1–8, final commit,<br/>dispose and terminal report"]]
    DB --> CL
    subgraph C["direct-build/coordinator.md (2.7k) › § Close"]
        CL["Caller owns the document file;<br/>the report says no change telemetry was recorded"]
        CL --> OK{"Clean archive, commit confirmed,<br/>closing footer present or amended?"}
        OK -->|yes| DONE["Direct build done."]
        OK -->|"no, or an escalation dismissed or undeliverable"| NOLINE["No closing line: Next step names the retry"]
    end
```

| Point | `/sai-explore` Direct Build route (`direct-build-explore.md`) | `/sai-direct-build` |
|---|---|---|
| Document | exported by `sai-state block --export`, per dispatch | the verified pair of Start, for every dispatch; the caller owns the file |
| Run state | mirrored in `direct-build-run@1` beside `explore-slice@1`; resume | conversation only; a new invocation starts from Start |
| Implementer start | `direct-build.js prepare` and `launch`, with the assignment record required | the same two calls with the verified pair, no store, no assignment |
| Step 1 assignment | `steps/backlog-assignment.md` ([Direct Build coordinator](../coordinators/explore-direct-build.md#21-backlog-assignment-step-1-explore-route) subsection 2.1) | none: the overlay is not loaded |
| Expert agent (Step 6c) | answer resolved at Start 3b and recorded | answer of Start 2, held in the conversation |
| Change telemetry | recorded | not recorded; the report says so |
| Publication | [build publication](../shared/build-publication.md) when the set's answer is `yes` | none |
| Escalation | native picker (obstacle policy) | native picker; unreachable or dismissed = stop, no closing line |

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [build publication](../shared/build-publication.md) ·
> [`/sai-explore`](sai-explore.md)

## 3. Workers

**Prompts:** Always loaded: 59.7k; with every on-demand file: 59.7k.

The workers are the Direct Build coordinator's, unchanged:

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-direct-build<br/>direct-build/coordinator.md (2.7k)<br/>explore/direct-build-coordinator.md (21.9k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>explore/direct-build-worker.md (8.6k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (6.3k)
        participant X as sai-expert-worker<br/>expert/worker.md (9.8k)
        participant A as sai-archive-worker<br/>archive/worker.md (1.5k) → archive/steps/direct-build-execute.md (7.7k), archive/steps/commit-message.md (1.2k)
    end
    U->>C: --document-file, --document-hash [--expert]
    C->>C: verify document · resolve the answer
    C->>I: implement from the document
    I-->>C: changed_files
    C->>C: suite gate
    C->>C: backfill-prepare · backfill-launch (worker route)
    C->>B: backfill drafts, then execute
    opt answer auto / ask
        C->>X: Step 6c expert agent
        C->>I: expert-change list
    end
    C->>C: stage-commit (direct-build-commit.js)
    C->>A: archive execute order
    C->>C: squash-open, message stretch, squash-commit
    C-->>U: report + Direct build done.
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Load tree

Root: `commands/claude/sai-direct-build.md`, installed as `commands/sai-direct-build.md`. Always loaded: 92.6k; with every on-demand file: 160.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 31 nodes, 16 conditional, 3 skills, 0 unresolved, 160.8k chars
commands/sai-direct-build.md  (0.7k)
  [skill] fetch
  sai/commands/direct-build/coordinator.md  (2.7k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/chat-language.md  (3.1k)
    sai/commands/explore/direct-build-coordinator.md  (21.9k)
      [skill] safe-operations
      sai/policies/test-execution.md  (15.6k)
      sai/policies/command-execution.md  (4.1k)
      sai/policies/no-commit-guard.md  (11.0k)
      sai/policies/subagent-coordinator.md  (8.5k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
      sai/orchestration/workers/bindings/direct-build-worker.md  (1.7k)
      sai/policies/slice-path-scope.md  (3.9k)
      sai/orchestration/workers/bindings/archive-worker.md  (1.7k)
      ? sai/policies/expert.md  (10.4k)
        ? sai/orchestration/workers/bindings/expert-worker.md  (1.7k)
          ? sai/policies/opencode-dispatch.md  (5.1k)
      ? sai/orchestration/workers/bindings/backfill-worker.md  (1.7k)
      ? sai/policies/backfill-draft-validation.md  (3.7k)
      ? sai/policies/issue-origin-preservation.md  (3.7k)
        ? sai/policies/stage-machine-documents.md  (4.3k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/adr-ddr-criteria.md  (1.9k)
      ? sai/policies/decision-record-creation.md  (5.1k)
      ? sai/commands/explore/direct-build-expert.md  (6.5k)
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/implementation-closing-report.md  (4.1k)
      ? sai/policies/autonomy-audit-log.md  (0.9k)
    ? sai/policies/tool-results.md  (3.0k)
```

```mermaid
flowchart LR
    N0["commands/sai-direct-build.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/direct-build/coordinator.md (2.7k)<br/>direct-build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N9["🔗 commands/explore/direct-build-coordinator.md (21.9k)<br/>Direct Build run"]
        N10["🔗 safe-operations skill"]
        N11["policies/test-execution.md (15.6k)<br/>choose, run, classify tests"]
        N12["policies/command-execution.md (4.1k)<br/>command mutation points"]
        N13["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N14["policies/subagent-coordinator.md (8.5k)<br/>run, receive, and dispose workers"]
        N16["🔗 orchestration/workers/bindings/direct-build-worker.md (1.7k)<br/>binding: creates sai-direct-build-worker"]
        N17["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N18["🔗 orchestration/workers/bindings/archive-worker.md (1.7k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N15["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N19["policies/expert.md (10.4k)<br/>expert checkpoint"]
        N20["🔗 orchestration/workers/bindings/expert-worker.md (1.7k)<br/>binding: creates sai-expert-worker"]
        N21["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N22["🔗 orchestration/workers/bindings/backfill-worker.md (1.7k)<br/>binding: creates sai-backfill-worker"]
        N23["policies/backfill-draft-validation.md (3.7k)<br/>draft CLI validation"]
        N24["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N25["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N26["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N27["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N28["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N29["commands/explore/direct-build-expert.md (6.5k)<br/>Step 6c expert stage"]
        N30["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N31["policies/implementation-closing-report.md (4.1k)<br/>closing report format"]
        N32["policies/autonomy-audit-log.md (0.9k)"]
        N33["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N6 --> N7
    N2 --> N8
    N2 --> N9
    N9 --> N10
    N9 --> N11
    N9 --> N12
    N9 --> N13
    N9 --> N14
    N14 -.->|"progress report to a step machine"| N15
    N9 --> N16
    N9 --> N17
    N9 --> N18
    N9 -.->|"Start 3b answer"| N19
    N19 --> N20
    N20 -.->|"route query answers opencode"| N21
    N9 -.->|"Step 3, worker route"| N22
    N9 -.->|"Step 4"| N23
    N9 -.->|"Step 3"| N24
    N24 -.->|"document registration, amendment, or export"| N25
    N25 --> N26
    N9 -.->|"Step 5"| N27
    N9 -.->|"Step 5, a decision qualifies"| N28
    N9 -.->|"Step 6c"| N29
    N9 -.->|"first obstacle"| N30
    N9 -.->|"terminal close"| N31
    N9 -.->|"on demand"| N32
    N2 -.->|"before reading a tool result"| N33
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N15,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [explore-direct-build](../coordinators/explore-direct-build.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator (the run) | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| Workers | [sai-direct-build-worker](../workers/sai-direct-build-worker.md) · [sai-backfill-worker](../workers/sai-backfill-worker.md) · [sai-archive-worker](../workers/sai-archive-worker.md) · [expert](../workers/sai-expert-worker.md) |
| Flows it skips | backlog assignment ([Direct Build coordinator](../coordinators/explore-direct-build.md#21-backlog-assignment-step-1-explore-route)) · [build publication](../shared/build-publication.md) |
| `/sai-explore` (the route it runs headless) | [commands/sai-explore.md](sai-explore.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |

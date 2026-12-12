# `/sai-direct-build`

| | |
|---|---|
| Kind | Command (main session follows its card, then the Direct Build card) |
| Size | Always loaded: 176.3k; with every on-demand file: 338.0k. |
| Wrappers | `commands/claude/sai-direct-build.md`, `commands/opencode/sai-direct-build.md` |
| Card | `sai/commands/direct-build/coordinator.md` (the document provider) |
| Run | `sai/commands/explore/direct-build-coordinator.md` → [Direct Build coordinator](../coordinators/explore-direct-build.md) |
| State | conversation only: no `sai-state` store, no `direct-build-run@1`, no resume |
| User page | [`docs/commands/sai-direct-build.md`](../../../commands/sai-direct-build.md) |

## Role

Runs the Direct Build route of `/sai-explore` for one stored change document,
headless: no route picker, no slice machine, no publication. Its own card only
verifies the document, resolves the expert agent answer, and lists where it
differs from the explore route; the Direct Build card does the run. It ends with
`Direct build done.` only after a clean archive and a confirmed final commit, so
a caller can tell a completed run from an escalated one.

## 1. Invocation and Start

**Prompts:** Always loaded: 33.4k; with every on-demand file: 33.4k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-direct-build.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name direct-build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["direct-build/coordinator.md (9.0k) › § Start"]
        S1["1. Take --expert"]
        S1 --> S2{"2. Exactly one --document-file<br/>and one --document-hash?"}
        S2 -->|no| E1["Cannot start … pass --document-file and --document-hash (end)"]
        S2 -->|yes| S3>"3. change-document.js verify-file<br/>(issue-format.md (23.8k) § Change document (Transport))"]
        S3 -->|"missing, unsafe, retired block, hash mismatch"| E2["Cannot start … does not verify (end)"]
        S3 --> S4["4. Change name: line of ## Change"]
        S4 --> S5{"5. Expert agent answer<br/>--expert → expert.build → Start question"}
        S5 -.->|"neither answers"| Q(["expert ¶ The Start question<br/>No / auto / ask"])
        S5 -->|"no question tool"| E3["Cannot start … no expert agent answer (end)"]
    end
    S5 & Q --> RUN[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class Q lazy
```

Nothing is written and no worker exists before step 5 resolves the answer. A
dismissed question is `no`.

> **Links:** [fetch](../skills/fetch.md) · [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 96.8k; with every on-demand file: 96.8k.

```mermaid
flowchart TD
    subgraph TR["direct-build/coordinator.md (9.0k) › § The run"]
        R["🔗 Fetch explore/direct-build-coordinator.md (66.2k)<br/>this command is its document provider"]
    end
    R --> DB[["Direct Build card: Start 2–4, The run steps 1–8, final commit"]]
    DB --> CL
    subgraph C["direct-build/coordinator.md (9.0k) › § Close"]
        CL["Dispose every worker and helper (worker-lifecycle.md (17.1k))"]
        CL --> REP["Terminal report (implementation-closing-report.md (4.5k))"]
        REP --> OK{"Clean archive, commit confirmed,<br/>closing footer present or amended?"}
        OK -->|yes| DONE["Direct build done."]
        OK -->|no| NOLINE["No closing line: Next step names the retry"]
    end
```

| Point | `/sai-explore` Direct Build route | `/sai-direct-build` |
|---|---|---|
| Document | exported by `sai-state block --export`, per slice | the verified pair of Start, for every dispatch; the caller owns the file |
| Run state | `direct-build-run@1` beside `explore-slice@1`; Resume | conversation only; a new invocation starts from Start |
| Step 1 assignment | [backlog implementation start](../shared/backlog-implementation-start.md) | skipped (¶ No assignment): no remote operation |
| Expert agent (Step 6c) | answer resolved at Start 3b | answer of Start 5, held in the conversation |
| Change telemetry | recorded | not recorded |
| Publication | [build publication](../shared/build-publication.md) when the set's answer is `yes` | none |
| Escalation | native picker | native picker; unreachable or dismissed = stop, no closing line |

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [backlog implementation start](../shared/backlog-implementation-start.md) ·
> [build publication](../shared/build-publication.md) ·
> [`/sai-explore`](sai-explore.md)

## 3. Workers

**Prompts:** Always loaded: 122.5k; with every on-demand file: 122.5k.

The workers are the Direct Build coordinator's, unchanged:

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-direct-build<br/>direct-build/coordinator.md (9.0k)<br/>explore/direct-build-coordinator.md (66.2k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>explore/direct-build-worker.md (10.5k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (14.9k)
        participant X as expert agenter<br/>expert/worker.md (9.2k)
        participant A as sai-archive-worker<br/>archive/worker.md (12.7k)
    end
    U->>C: --document-file, --document-hash [--expert]
    C->>C: verify document · resolve the answer
    C->>I: implement from the document
    I-->>C: changed_files
    C->>C: suite gate
    C->>B: backfill drafts, then execute
    opt answer auto / ask
        C->>X: Step 6c expert agent
        C->>I: expert-change list
    end
    C->>A: archive execute order
    C->>C: final commit (squash)
    C-->>U: report + Direct build done.
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [budget-executor](../workers/budget-executor.md)

## Load tree

Root: `commands/claude/sai-direct-build.md`, installed as `commands/sai-direct-build.md`. Always loaded: 176.3k; with every on-demand file: 338.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 41 nodes, 22 conditional, 4 skills, 0 unresolved, 337.7k chars
commands/sai-direct-build.md  (0.7k)
  [skill] fetch
  sai/commands/direct-build/coordinator.md  (9.0k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (7.7k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/chat-language.md  (3.0k)
    sai/commands/explore/direct-build-coordinator.md  (66.2k)
      sai/policies/remember.md  (2.8k)
        [skill] token-efficient-languages
      [skill] safe-operations
      [skill] budget-executor
      sai/policies/command-execution.md  (5.1k)
      sai/policies/no-commit-guard.md  (11.2k)
      sai/policies/worker-report-transport.md  (11.7k)
        ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/worker-report-author.md  (2.6k)
        ? sai/policies/worker-report-receiver.md  (18.9k)
        ? sai/policies/worker-report-budget.md  (5.2k)
      sai/policies/stage-machine.md  (12.7k)
      sai/policies/stage-machine-documents.md  (10.0k)
      sai/policies/stage-machine-direct-build.md  (1.4k)
      sai/policies/repository-artifact-scope.md  (1.5k)
      sai/orchestration/workers/bindings/direct-build-worker.md  (2.6k)
        sai/policies/worker-lifecycle.md  (17.1k)
      sai/policies/slice-path-scope.md  (3.9k)
      sai/orchestration/workers/bindings/archive-worker.md  (2.6k)
      ? sai/policies/test-execution.md  (15.3k)
      ? sai/policies/implementation-closing-report.md  (4.5k)
      ? sai/commands/explore/direct-build-resume.md  (5.3k)
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/backlog-implementation-start.md  (11.5k)
      ? sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/orchestration/workers/bindings/backfill-worker.md  (2.6k)
      ? sai/policies/scenario-preservation.md  (3.2k)
      ? sai/policies/backfill-draft-validation.md  (3.8k)
      ? sai/policies/adr-ddr-criteria.md  (1.9k)
      ? sai/policies/decision-record-creation.md  (5.0k)
      ? sai/commands/explore/direct-build-expert.md  (5.4k)
      ? sai/policies/change-telemetry.md  (15.6k)
      ? sai/commands/build/publication.md  (5.7k)
    ? sai/policies/tool-results.md  (2.9k)
    ? sai/policies/expert.md  (27.3k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
        ? sai/policies/opencode-dispatch.md  (6.7k)
```

```mermaid
flowchart LR
    N0["commands/sai-direct-build.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/direct-build/coordinator.md (9.0k)<br/>direct-build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N7["🔗 commands/explore/direct-build-coordinator.md (66.2k)<br/>Direct Build run"]
        N8["policies/remember.md (2.8k)<br/>standing session rules"]
        N9["🔗 token-efficient-languages skill"]
        N10["🔗 safe-operations skill"]
        N11["🔗 budget-executor skill"]
        N12["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N13["policies/no-commit-guard.md (11.2k)<br/>HEAD-immobility guard"]
        N14["policies/worker-report-transport.md (11.7k)<br/>report file + hash transport"]
        N19["policies/stage-machine.md (12.7k)<br/>sai-state store and verbs"]
        N20["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N21["policies/stage-machine-direct-build.md (1.4k)<br/>direct-build-run@1"]
        N22["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N23["🔗 orchestration/workers/bindings/direct-build-worker.md (2.6k)<br/>binding: creates sai-direct-build-worker"]
        N24["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N25["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N26["🔗 orchestration/workers/bindings/archive-worker.md (2.6k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N15["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N16["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N17["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N18["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
        N27["policies/test-execution.md (15.3k)<br/>choose, run, classify tests"]
        N28["policies/implementation-closing-report.md (4.5k)<br/>closing report format"]
        N29["commands/explore/direct-build-resume.md (5.3k)<br/>resume a parked slice"]
        N30["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N31["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N32["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N33["🔗 orchestration/workers/bindings/backfill-worker.md (2.6k)<br/>binding: creates sai-backfill-worker"]
        N34["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N35["policies/backfill-draft-validation.md (3.8k)<br/>draft CLI validation"]
        N36["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N37["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N38["commands/explore/direct-build-expert.md (5.4k)<br/>Step 6c expert stage"]
        N39["policies/change-telemetry.md (15.6k)<br/>telemetry.md"]
        N40["🔗 commands/build/publication.md (5.7k)<br/>PR publication"]
        N41["policies/tool-results.md (2.9k)<br/>meaning of tool outputs"]
        N42["policies/expert.md (27.3k)<br/>expert checkpoint"]
        N43["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N44["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N8 --> N9
    N7 --> N10
    N7 --> N11
    N7 --> N12
    N7 --> N13
    N7 --> N14
    N14 -.->|"progress report to a step machine"| N15
    N14 -.->|"saving a report as a routed worker"| N16
    N14 -.->|"subagent operation or report receipt"| N17
    N14 -.->|"dispatching a budget agent"| N18
    N7 --> N19
    N7 --> N20
    N7 --> N21
    N7 --> N22
    N7 --> N23
    N23 --> N24
    N7 --> N25
    N7 --> N26
    N7 -.->|"Step 2b test runs"| N27
    N7 -.->|"terminal close"| N28
    N7 -.->|"intent=resume-direct-build"| N29
    N7 -.->|"first obstacle"| N30
    N7 -.->|"Step 1"| N31
    N7 -.->|"Step 3"| N32
    N7 -.->|"Step 3, worker route"| N33
    N7 -.->|"Step 4"| N34
    N7 -.->|"Step 4"| N35
    N7 -.->|"Step 5"| N36
    N7 -.->|"Step 5, a decision qualifies"| N37
    N7 -.->|"Step 6c"| N38
    N7 -.->|"clean archive"| N39
    N7 -.->|"set answer yes"| N40
    N2 -.->|"before reading a tool result"| N41
    N2 -.->|"Start 5, no argument or setting"| N42
    N42 --> N43
    N43 -.->|"route query answers opencode"| N44
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N15,N16,N17,N18,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42,N43,N44 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [explore-direct-build](../coordinators/explore-direct-build.md) ·
> [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
> [build-publication](../shared/build-publication.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

| Node | Page |
|---|---|
| Direct Build coordinator (the run) | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| Workers | [sai-direct-build-worker](../workers/sai-direct-build-worker.md) · [sai-backfill-worker](../workers/sai-backfill-worker.md) · [sai-archive-worker](../workers/sai-archive-worker.md) · [expert](../workers/sai-expert-worker.md) · [budget-executor](../workers/budget-executor.md) |
| Shared flows it skips | [backlog implementation start](../shared/backlog-implementation-start.md) · [build publication](../shared/build-publication.md) |
| `/sai-explore` (the route it runs headless) | [commands/sai-explore.md](sai-explore.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |

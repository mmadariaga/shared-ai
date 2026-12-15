# `/sai-direct-build`

| | |
|---|---|
| Kind | Command (main session follows its card, then the Direct Build card) |
| Size | Always loaded: 124.6k; with every on-demand file: 259.9k. |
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

**Prompts:** Always loaded: 26.4k; with every on-demand file: 26.4k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-direct-build.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name direct-build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["direct-build/coordinator.md (7.8k) › § Start"]
        S1>"1. invocation.js direct-build<br/>--expert + exactly one --document-file and --document-hash"]
        S1 -->|"ok: false"| E1["message (end, nothing written)"]
        S1 --> S2["2. Keep expert, document_file, hash"]
        S2 --> S3>"3. change-document.js verify-file<br/>(issue-format.md (17.9k) § Change document (Transport))"]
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

**Prompts:** Always loaded: 52.8k; with every on-demand file: 52.8k.

```mermaid
flowchart TD
    subgraph TR["direct-build/coordinator.md (7.8k) › § The run"]
        R["🔗 Fetch explore/direct-build-coordinator.md (23.5k)<br/>this command is its document provider"]
    end
    R --> DB[["Direct Build card: Start 2–4, The run steps 1–8, final commit"]]
    DB --> CL
    subgraph C["direct-build/coordinator.md (7.8k) › § Close"]
        CL["Dispose every worker and helper (worker-lifecycle.md (17.5k))"]
        CL --> REP["Terminal report (implementation-closing-report.md (4.1k))"]
        REP --> OK{"Clean archive, commit confirmed,<br/>closing footer present or amended?"}
        OK -->|yes| DONE["Direct build done."]
        OK -->|no| NOLINE["No closing line: Next step names the retry"]
    end
```

| Point | `/sai-explore` Direct Build route | `/sai-direct-build` |
|---|---|---|
| Document | exported by `sai-state block --export`, per slice | the verified pair of Start, for every dispatch; the caller owns the file |
| Run state | `direct-build-run@1` beside `explore-slice@1`; Resume | conversation only; a new invocation starts from Start |
| Step 1 assignment | [backlog implementation start](../shared/backlog-implementation-start.md) | skipped: the card runs it on the explore route only |
| Expert agent (Step 6c) | answer resolved at Start 3b | answer of Start 5, held in the conversation |
| Change telemetry | recorded | not recorded |
| Publication | [build publication](../shared/build-publication.md) when the set's answer is `yes` | none |
| Escalation | native picker | native picker; unreachable or dismissed = stop, no closing line |

> **Links:** [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [backlog implementation start](../shared/backlog-implementation-start.md) ·
> [build publication](../shared/build-publication.md) ·
> [`/sai-explore`](sai-explore.md)

## 3. Workers

**Prompts:** Always loaded: 78.2k; with every on-demand file: 78.2k.

The workers are the Direct Build coordinator's, unchanged:

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-direct-build<br/>direct-build/coordinator.md (7.8k)<br/>explore/direct-build-coordinator.md (23.5k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>explore/direct-build-worker.md (10.1k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (14.6k)
        participant X as expert agenter<br/>expert/worker.md (9.8k)
        participant A as sai-archive-worker<br/>archive/worker.md (12.4k)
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
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Load tree

Root: `commands/claude/sai-direct-build.md`, installed as `commands/sai-direct-build.md`. Always loaded: 124.6k; with every on-demand file: 259.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 40 nodes, 24 conditional, 3 skills, 0 unresolved, 259.7k chars
commands/sai-direct-build.md  (0.7k)
  [skill] fetch
  sai/commands/direct-build/coordinator.md  (7.8k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.8k)
    sai/policies/chat-language.md  (3.0k)
    sai/commands/explore/direct-build-coordinator.md  (23.5k)
      [skill] safe-operations
      sai/policies/test-execution.md  (15.5k)
      sai/policies/command-execution.md  (5.1k)
      sai/policies/no-commit-guard.md  (11.0k)
      sai/policies/worker-report-transport.md  (12.0k)
        ? sai/policies/worker-report-author.md  (3.2k)
        ? sai/policies/worker-report-budget.md  (5.4k)
      sai/orchestration/workers/bindings/direct-build-worker.md  (3.4k)
        sai/policies/worker-lifecycle.md  (17.5k)
      sai/policies/slice-path-scope.md  (3.9k)
      sai/orchestration/workers/bindings/archive-worker.md  (3.4k)
      ? sai/commands/explore/direct-build-resume.md  (7.2k)
      ? sai/policies/backlog-implementation-start.md  (11.5k)
      ? sai/orchestration/workers/bindings/backfill-worker.md  (3.4k)
      ? sai/policies/backfill-draft-validation.md  (4.0k)
      ? sai/policies/scenario-preservation.md  (3.2k)
      ? sai/policies/issue-origin-preservation.md  (3.7k)
        ? sai/policies/stage-machine-documents.md  (4.3k)
      ? sai/policies/adr-ddr-criteria.md  (1.9k)
      ? sai/policies/decision-record-creation.md  (5.0k)
      ? sai/commands/explore/direct-build-expert.md  (6.6k)
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/change-telemetry.md  (4.8k)
      ? sai/commands/build/publication.md  (5.6k)
      ? sai/policies/implementation-closing-report.md  (4.1k)
      ? sai/policies/autonomy-audit-log.md  (0.9k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/expert.md  (10.7k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (3.4k)
        ? sai/policies/worker-report-receiver.md  (20.2k)
          ? sai/policies/stage-machine-steps.md  (3.6k)
            ? sai/policies/stage-machine.md  (5.9k)
        ? sai/policies/opencode-dispatch.md  (7.3k)
```

```mermaid
flowchart LR
    N0["commands/sai-direct-build.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/direct-build/coordinator.md (7.8k)<br/>direct-build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N8["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N9["🔗 commands/explore/direct-build-coordinator.md (23.5k)<br/>Direct Build run"]
        N10["🔗 safe-operations skill"]
        N11["policies/test-execution.md (15.5k)<br/>choose, run, classify tests"]
        N12["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N13["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N14["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N17["🔗 orchestration/workers/bindings/direct-build-worker.md (3.4k)<br/>binding: creates sai-direct-build-worker"]
        N18["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
        N19["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N20["🔗 orchestration/workers/bindings/archive-worker.md (3.4k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N15["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N16["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N21["commands/explore/direct-build-resume.md (7.2k)<br/>resume a parked slice"]
        N22["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N23["🔗 orchestration/workers/bindings/backfill-worker.md (3.4k)<br/>binding: creates sai-backfill-worker"]
        N24["policies/backfill-draft-validation.md (4.0k)<br/>draft CLI validation"]
        N25["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N26["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N27["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N28["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N29["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N30["commands/explore/direct-build-expert.md (6.6k)<br/>Step 6c expert stage"]
        N31["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N32["policies/change-telemetry.md (4.8k)<br/>telemetry.md"]
        N33["🔗 commands/build/publication.md (5.6k)<br/>PR publication"]
        N34["policies/implementation-closing-report.md (4.1k)<br/>closing report format"]
        N35["policies/autonomy-audit-log.md (0.9k)"]
        N36["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N37["policies/expert.md (10.7k)<br/>expert checkpoint"]
        N38["🔗 orchestration/workers/bindings/expert-worker.md (3.4k)<br/>binding: creates sai-expert-worker"]
        N39["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N40["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N41["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N42["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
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
    N14 -.->|"saving a report as a routed worker"| N15
    N14 -.->|"dispatching a budget agent"| N16
    N9 --> N17
    N17 --> N18
    N9 --> N19
    N9 --> N20
    N9 -.->|"intent=resume-direct-build"| N21
    N9 -.->|"Step 1"| N22
    N9 -.->|"Step 3, worker route"| N23
    N9 -.->|"Step 4"| N24
    N9 -.->|"Step 4"| N25
    N9 -.->|"Step 3"| N26
    N26 -.->|"document registration, amendment, or export"| N27
    N9 -.->|"Step 5"| N28
    N9 -.->|"Step 5, a decision qualifies"| N29
    N9 -.->|"Step 6c"| N30
    N9 -.->|"first obstacle"| N31
    N9 -.->|"clean archive"| N32
    N9 -.->|"set answer yes"| N33
    N9 -.->|"terminal close"| N34
    N9 -.->|"on demand"| N35
    N2 -.->|"before reading a tool result"| N36
    N2 -.->|"Start 5, no argument or setting"| N37
    N37 --> N38
    N38 -.->|"subagent operation or report receipt"| N39
    N39 -.->|"progress report to a step machine"| N40
    N40 --> N41
    N38 -.->|"route query answers opencode"| N42
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N15,N16,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [explore-direct-build](../coordinators/explore-direct-build.md) ·
> [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
> [build-publication](../shared/build-publication.md) ·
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
| Shared flows it skips | [backlog implementation start](../shared/backlog-implementation-start.md) · [build publication](../shared/build-publication.md) |
| `/sai-explore` (the route it runs headless) | [commands/sai-explore.md](sai-explore.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |

# `/sai-direct-build`

| | |
|---|---|
| Kind | Command (main session follows its card, then the Direct Build card) |
| Size | Always loaded: 118.6k; with every on-demand file: 208.0k. |
| Wrappers | `commands/claude/sai-direct-build.md`, `commands/opencode/sai-direct-build.md` |
| Card | `sai/commands/direct-build/coordinator.md` (the document provider) |
| Run | `sai/commands/direct-build/run.md` → [Direct Build coordinator](../coordinators/direct-build-run.md) |
| State | conversation only: no `sai-state` store, no resume |
| User page | [`docs/commands/sai-direct-build.md`](../../../commands/sai-direct-build.md) |

## Role

Runs the Direct Build card for one crystallized change document, headless: no
route picker and no slice machine. [`/sai-explore`](sai-explore.md) hands a Direct
build change off to it and starts no worker itself. Its own card classifies the input (a
pasted document, a file-and-hash pair, or an issue URL) in one `invocation.js`
call, refuses a change name or free text, collects all pending
start-up answers in one round (or, with `--unattended`, none: each answer comes from its flag, setting, or default), publishes after a
`yes`, and owns the close; the Direct Build card does the run. It ends with
`Direct build ok: <action>.` or `Direct build ok with warnings: <action>.` only after a clean archive and a confirmed final commit, so
a caller can tell a completed run from an escalated one.

## 1. Invocation and Start

**Prompts:** Always loaded: 14.5k; with every on-demand file: 27.2k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-direct-build.md (0.8k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name direct-build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["direct-build/coordinator.md (10.0k) › § Start"]
        S1>"1-2. invocation.js direct-build<br/>pasted document, file-and-hash pair, or https issue URL;<br/>--publish yes|no, --expert"]
        S1 -->|"ok: false (change name, free text, bad arguments, does not verify)"| E1["message (end, nothing written)"]
        S1 --> S3["3. Document reference<br/>reference: as given · url: plan/issue-import.md (3.7k) · pasted: transfer directory + hash"]
        S3 -->|"pasted or reference"| S4["4. Validate: change-document.js check dispatchable"]
        S3 -->|"url"| GATE
        S4 --> GATE{"Depends on / Blocked by:<br/>undelivered prerequisites?"}
        GATE -->|"unattended, stop or dismissal"| HALT["Report blockers; no branch, repository write or worker"]
        GATE -->|"none or Continue"| S5
        S5("5. Start round<br/>start-round.md (8.4k): branch, base, type, assignment (url only), expert, publication<br/>one question round, before any write; --unattended: no round, unattended-run.md (4.3k) defaults")
        S5 -->|"no question tool for the expert question"| E3["Cannot start … no expert agent answer (end)"]
        S5 --> AP["after the round: branch create, publication authorization held, assignment apply"]
        AP --> S6["6. Expert agent answer held, passed to prepare --expert"]
        S6 --> S7["7. Publication answer held: choice, authorized_target"]
    end
    S7 --> RUN[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class S5 lazy
```

Before worker dispatch, a paste or import can create a temporary document.
The start round asks every start-up question once, before any write: a new change creates its branch in any form, and only the URL path assigns the issue, each with its own approval. With `--unattended` the round is not shown: the answers come from their sources, the issue is never assigned, and a problem that needs a decision stops the run. The [Start check](sai-plan.md#2-questions-before-the-first-worker) of `unattended-run.md` then compares the branch with its upstream before any worker, for every input form.

> **Links:** [fetch](../skills/fetch.md) · [start round](../shared/start-round.md) ·
> [publication answer](../shared/publication-answer.md) · [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 36.9k; with every on-demand file: 36.9k.

```mermaid
flowchart TD
    subgraph TR["direct-build/coordinator.md (10.0k) › § The run"]
        R["🔗 Fetch direct-build/run.md (21.6k)<br/>Start's verified pair as its document provider, change_name as the change;<br/>under ask, a dismissed reconciliation keeps no correction"]
    end
    R --> DB[["Direct Build card: Start 1–4, The run steps 1–8, final commit,<br/>dispose and terminal report"]]
    DB --> CL
    subgraph C["direct-build/coordinator.md (10.0k) › § Close"]
        CL["🔗 Publication after a yes (build/publication.md (5.3k));<br/>releases the import or document directory (the reference file stays);<br/>status then Next step"]
        CL --> OK{"Clean archive, commit confirmed,<br/>closing footer present, amended or not required?"}
        OK -->|yes| DONE["Direct build ok or ok with warnings: review or optional publication"]
        OK -->|"no, or an escalation dismissed or undeliverable"| STOPPED["Direct build stopped: restart or manual recovery"]
    end
```

| Point | `/sai-direct-build` |
|---|---|
| Document | the pair of Start (given, imported, or written from the pasted text), for every dispatch |
| Run state | conversation only; a new invocation starts from Start |
| Implementer start | `direct-build.js prepare` and `launch` with the verified pair and `--run-dir` |
| Assignment | only the issue URL form offers assignment; every document form can trigger the branch offer |
| Expert agent (Step 6c) | answer of Start 2, held in the conversation |
| Change telemetry | not recorded |
| Publication | [build publication](../shared/build-publication.md) when the answer of Start is `yes` |
| Escalation | native picker; unreachable or dismissed = stopped with recovery action |

> **Links:** [Direct Build coordinator](../coordinators/direct-build-run.md) ·
> [build publication](../shared/build-publication.md) ·
> [`/sai-explore`](sai-explore.md)

## 3. Workers

**Prompts:** Always loaded: 68.5k; with every on-demand file: 68.5k.

The workers are the Direct Build coordinator's, unchanged:

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-direct-build<br/>direct-build/coordinator.md (10.0k)<br/>direct-build/run.md (21.6k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>direct-build/worker.md (9.6k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (6.3k)
        participant X as sai-expert-worker<br/>expert/worker.md (10.6k)
        participant A as sai-archive-worker<br/>archive/worker.md (1.5k) → archive/steps/direct-build-execute.md (7.7k), archive/steps/commit-message.md (1.2k)
    end
    U->>C: [--publish yes|no] [--expert] document, pair or issue URL
    C->>C: classify and validate · resolve the answers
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
    C-->>U: report + Direct build ok: <action>.
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Load tree

Root: `commands/claude/sai-direct-build.md`, installed as `commands/sai-direct-build.md`. Always loaded: 118.6k; with every on-demand file: 208.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 40 nodes, 21 conditional, 3 skills, 0 unresolved, 208.0k chars
commands/sai-direct-build.md  (0.8k)
  [skill] fetch
  sai/commands/direct-build/coordinator.md  (10.0k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/chat-language.md  (3.1k)
    sai/policies/start-round.md  (8.4k)
      sai/policies/question-rounds.md  (2.4k)
    sai/policies/publication-answer.md  (3.4k)
    sai/commands/direct-build/run.md  (21.6k)
      [skill] safe-operations
      sai/policies/test-execution.md  (16.8k)
      sai/policies/command-execution.md  (4.1k)
      sai/policies/no-commit-guard.md  (11.0k)
      sai/policies/subagent-coordinator.md  (10.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
      sai/orchestration/workers/bindings/direct-build-worker.md  (1.8k)
      sai/policies/slice-path-scope.md  (3.9k)
      sai/orchestration/workers/bindings/archive-worker.md  (1.8k)
      ? sai/orchestration/workers/bindings/backfill-worker.md  (1.8k)
      ? sai/policies/backfill-draft-validation.md  (3.7k)
      ? sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/policies/adr-ddr-criteria.md  (1.9k)
      ? sai/policies/decision-record-creation.md  (5.1k)
      ? sai/commands/direct-build/expert-stage.md  (6.4k)
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/autonomy-audit-log.md  (0.9k)
    ? sai/policies/tool-results.md  (3.2k)
    ? sai/commands/plan/issue-import.md  (3.7k)
    ? sai/policies/block-hygiene-judgment.md  (3.4k)
      ? sai/policies/stage-machine-documents.md  (4.5k)
        ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/blocked-by.md  (3.4k)
    ? sai/policies/unattended-run.md  (4.3k)
    ? sai/policies/expert.md  (10.0k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
        ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/commands/build/publication.md  (5.3k)
    ? sai/policies/implementation-closing-report.md  (5.3k)
```

```mermaid
flowchart LR
    N0["commands/sai-direct-build.md (0.8k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/direct-build/coordinator.md (10.0k)<br/>direct-build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/tool-source.md (1.6k)"]
        N9["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N10["policies/start-round.md (8.4k)<br/>one start-up question round"]
        N11["policies/question-rounds.md (2.4k)"]
        N12["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N13["🔗 commands/direct-build/run.md (21.6k)<br/>Direct Build run"]
        N14["🔗 safe-operations skill"]
        N15["policies/test-execution.md (16.8k)<br/>choose, run, classify tests"]
        N16["policies/command-execution.md (4.1k)<br/>command mutation points"]
        N17["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N18["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N20["🔗 orchestration/workers/bindings/direct-build-worker.md (1.8k)<br/>binding: creates sai-direct-build-worker"]
        N21["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N22["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N19["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N23["🔗 orchestration/workers/bindings/backfill-worker.md (1.8k)<br/>binding: creates sai-backfill-worker"]
        N24["policies/backfill-draft-validation.md (3.7k)<br/>draft CLI validation"]
        N25["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N26["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N27["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N28["commands/direct-build/expert-stage.md (6.4k)<br/>Step 6c expert stage"]
        N29["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N30["policies/autonomy-audit-log.md (0.9k)"]
        N31["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N32["commands/plan/issue-import.md (3.7k)<br/>issue URL import"]
        N33["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N34["policies/stage-machine-documents.md (4.5k)<br/>document emit and export"]
        N35["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N36["policies/blocked-by.md (3.4k)"]
        N37["policies/unattended-run.md (4.3k)"]
        N38["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N39["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N40["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N41["🔗 commands/build/publication.md (5.3k)<br/>PR publication"]
        N42["policies/implementation-closing-report.md (5.3k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N6 --> N7
    N6 --> N8
    N2 --> N9
    N2 --> N10
    N10 --> N11
    N2 --> N12
    N2 --> N13
    N13 --> N14
    N13 --> N15
    N13 --> N16
    N13 --> N17
    N13 --> N18
    N18 -.->|"progress report to a step machine"| N19
    N13 --> N20
    N13 --> N21
    N13 --> N22
    N13 -.->|"Step 3, worker route"| N23
    N13 -.->|"Step 4"| N24
    N13 -.->|"Step 3"| N25
    N13 -.->|"Step 5"| N26
    N13 -.->|"Step 5, a decision qualifies"| N27
    N13 -.->|"Step 6c"| N28
    N13 -.->|"first obstacle"| N29
    N13 -.->|"on demand"| N30
    N2 -.->|"before reading a tool result"| N31
    N2 -.->|"on demand"| N32
    N2 -.->|"on demand"| N33
    N33 -.->|"document registration, amendment, or export"| N34
    N34 --> N35
    N2 -.->|"on demand"| N36
    N2 -.->|"on demand"| N37
    N2 -.->|"Start 5, no argument or setting"| N38
    N38 --> N39
    N39 -.->|"route query answers opencode"| N40
    N2 -.->|"on demand"| N41
    N2 -.->|"on demand"| N42
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N19,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [direct-build-run](../coordinators/direct-build-run.md) ·
> [build-publication](../shared/build-publication.md) ·
> [publication-answer](../shared/publication-answer.md) ·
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
| Direct Build coordinator (the run) | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |
| Workers | [sai-direct-build-worker](../workers/sai-direct-build-worker.md) · [sai-backfill-worker](../workers/sai-backfill-worker.md) · [sai-archive-worker](../workers/sai-archive-worker.md) · [expert](../workers/sai-expert-worker.md) |
| `/sai-explore` (hands off to this command) | [commands/sai-explore.md](sai-explore.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |

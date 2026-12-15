# `/sai-backfill`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 101.4k; with every on-demand file: 156.1k. |
| Wrappers | `commands/claude/sai-backfill.md`, `commands/opencode/sai-backfill.md` |
| Card | `sai/commands/backfill/coordinator.md` (only this command loads it) |
| Worker | [`sai-backfill-worker`](../workers/sai-backfill-worker.md) (`backfill/worker.md` → `instructions.md`) |
| State | conversation only: no `sai-state` session; attempts per obstacle (`worker`, `draft`) kept in the conversation |
| User page | [`docs/commands/sai-backfill.md`](../../../commands/sai-backfill.md) |

## Role

Reconstructs `proposal.md`, capability specs, and `.openspec.yaml` for a change
that was implemented without the workflow, from a diff (`--staged`,
`--unstaged`, `--diff <sha>`). The worker owns the whole technical procedure and
the interview; the coordinator owns the questions, the draft validation, and
every write into `openspec/changes/{name}/`. Drafts never travel as message text:
only transfer-file references do. It ends with the `## Ready to Archive` block.

## 1. Start

**Prompts:** Always loaded: 19.4k; with every on-demand file: 19.4k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-backfill.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name backfill, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["backfill/coordinator.md (18.8k) › § Start"]
        S1>"1. Transfer directory<br/>subagent-reports.js open (drafts)"]
        S1 --> S2>"2. Report directory<br/>subagent-reports.js open (reports, separate)"]
        S2 --> S3>"3. Open the guard window<br/>no-commit-guard snapshot → guard_base"]
        S3 --> S4["🔗 4. Create the worker<br/>sai-backfill-worker (backfill-worker binding, § Coordinator cycle)<br/>creation message: --report-dir, --transfer-dir,<br/>then arguments_value byte for byte · watch launched"]
    end
    S4 --> RUN[["🔗 § The run (section 2)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class S4 subagent
```

An `exit 2` of `subagent-reports.js open` (no harness temp root) stops the run before any
dispatch.

> **Links:** [fetch](../skills/fetch.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 18.8k; with every on-demand file: 18.8k.

```mermaid
flowchart TD
    subgraph TR["backfill/coordinator.md (18.8k) › § The run"]
        RC>"receive --kind terminal --command backfill<br/>union of changed_files"]
        RC --> ST{"Report status"}
        ST -->|needs_input| G1>"¶ Guard: verify the window"]
        G1 --> NI{"¶ Needs input<br/>kind of ask?"}
        NI -->|"closed choice: diff source, intent, conflict, change name"| PK(["Native picker, worker payload alongside"])
        NI -->|"open-ended: Q1, Q2, reconciliation, intent, base SHA"| TX(["Plain text once, end the turn"])
        PK & TX --> FW["Forward the exact answer to the same worker<br/>(new guard window)"]
        FW --> RC
        ST -->|"completed with draft_references"| VAL[["🔗 § Validation and execution (section 3)"]]
        ST -->|"stop text: name required, empty diff, aborted"| STOP["Print the summary verbatim, no write"]
        RC -.-> UD["¶ Writable paths of the watch<br/>report dir + transfer dir; one watch kept until the dispose"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FW subagent
```

An unattended envelope (a detected change document, a diff-source token, and
`--fast-track`) yields no `needs_input`: the run goes straight to validation.

> **Links:** [section 3](#3-validation-and-execution)

## 3. Validation and execution

**Prompts:** Always loaded: 22.5k; with every on-demand file: 22.5k.

```mermaid
flowchart TD
    subgraph VE["backfill/coordinator.md (18.8k) › § The run › § Validation and execution"]
        V0>"subagent-reports.js verify each reference ·<br/>destinations only .openspec.yaml, proposal.md, specs/*/spec.md"]
        V0 --> IOP["issue-origin-preservation.md (3.7k) handoff check<br/>(lost origin = warning)"]
        IOP --> V1["1. Schema: .openspec.yaml keys · POST-HOC RECORD proposal ·<br/>sai-workflow delta specs · no design / tasks"]
        V1 --> V2>"2. scenario-preservation · check-delta-headers.js ·<br/>backfill-draft-validation (OpenSpec CLI fingerprint)"]
        V2 -->|fails| V3["3. Return the report to the same worker<br/>(draft obstacle attempt)"]
        V3 --> V0
        V2 -->|"openspec-cli-unavailable"| FM(["Force majeure: escalate at once"])
        V2 -->|valid| V4>"4. Fingerprint check → subagent-reports.js materialize each draft<br/>→ dispose the worker"]
    end
    V4 --> CL
    subgraph CLS["backfill/coordinator.md (18.8k) › § Close"]
        CL["Close transfer + report dirs · remove validation projects"]
        CL --> OUT["🔗 Summary · Backfill complete in openspec/changes/{name}/.<br/>§ Ready to Archive → /sai-archive {name}"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class V3 subagent
```

**§ Direct Build (unattended) prepare and execute** of this card describes the
other route of the same worker: prepare returns references, the coordinator
validates them as above, and a `--direct-build-execute` continuation has the
worker write the exact validated order. The [Direct Build
coordinator](../coordinators/explore-direct-build.md) drives that route (its Steps
3 and 6); `/sai-backfill` itself always takes the ordinary route and writes the
drafts with `materialize`.

> **Links:** [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [Direct Build coordinator](../coordinators/explore-direct-build.md) ·
> [`/sai-archive`](sai-archive.md) (the handoff)

## Obstacles

`worker` (invalid or missing report, silence, drift) and `draft`
(reference, schema, delta-header, or CLI validation failure), each with a budget
of 3 attempts in the conversation. A second consecutive invalid report replaces
the worker with a hand-over of the original arguments, both directories, the
interview answers, the confirmed name, and the latest references; it can never
replay an executed order.

## Load tree

Root: `commands/claude/sai-backfill.md`, installed as `commands/sai-backfill.md`. Always loaded: 101.4k; with every on-demand file: 156.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 24 nodes, 9 conditional, 3 skills, 0 unresolved, 156.1k chars
commands/sai-backfill.md  (0.6k)
  [skill] fetch
  sai/commands/backfill/coordinator.md  (18.8k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.8k)
    sai/policies/worker-report-transport.md  (12.0k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/worker-report-author.md  (3.2k)
      ? sai/policies/worker-report-receiver.md  (20.2k)
      ? sai/policies/worker-report-budget.md  (5.4k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/no-commit-guard.md  (11.0k)
    sai/policies/chat-language.md  (3.0k)
    sai/orchestration/workers/bindings/backfill-worker.md  (3.4k)
      sai/policies/worker-lifecycle.md  (17.5k)
      ? sai/policies/opencode-dispatch.md  (7.3k)
    sai/policies/issue-origin-preservation.md  (3.7k)
      ? sai/policies/stage-machine-documents.md  (4.3k)
    sai/policies/backfill-draft-validation.md  (4.0k)
    sai/policies/scenario-preservation.md  (3.2k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/tool-results.md  (3.0k)
```

```mermaid
flowchart LR
    N0["commands/sai-backfill.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/backfill/coordinator.md (18.8k)<br/>backfill card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N9["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N15["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N16["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N17["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N18["🔗 orchestration/workers/bindings/backfill-worker.md (3.4k)<br/>binding: creates sai-backfill-worker"]
        N19["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
        N21["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N23["policies/backfill-draft-validation.md (4.0k)<br/>draft CLI validation"]
        N24["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N11["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N12["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N13["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N14["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N20["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N22["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N25["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N26["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N2 --> N9
    N9 -.->|"progress report to a step machine"| N10
    N10 --> N11
    N9 -.->|"saving a report as a routed worker"| N12
    N9 -.->|"subagent operation or report receipt"| N13
    N9 -.->|"dispatching a budget agent"| N14
    N2 --> N15
    N2 --> N16
    N2 --> N17
    N2 --> N18
    N18 --> N19
    N18 -.->|"route query answers opencode"| N20
    N2 --> N21
    N21 -.->|"document registration, amendment, or export"| N22
    N2 --> N23
    N2 --> N24
    N2 -.->|"before an improvised hand-back"| N25
    N2 -.->|"before reading a tool result"| N26
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N11,N12,N13,N14,N20,N22,N25,N26 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md)

## Links

| Node | Page |
|---|---|
| `sai-backfill-worker` | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| Direct Build coordinator (prepare and execute route) | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `/sai-archive` (the handoff) | [commands/sai-archive.md](sai-archive.md) |

# `/sai-backfill`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 62.5k; with every on-demand file: 82.1k. |
| Wrappers | `commands/claude/sai-backfill.md`, `commands/opencode/sai-backfill.md` |
| Card | `sai/commands/backfill/coordinator.md` (only this command loads it) |
| Worker | [`sai-backfill-worker`](../workers/sai-backfill-worker.md) (`backfill/worker.md` router → `instructions.md` on this route) |
| State | conversation only: no `sai-state` session; attempts per obstacle (`worker`, `draft`) kept in the conversation |
| User page | [`docs/commands/sai-backfill.md`](../../../commands/sai-backfill.md) |

## Role

Reconstructs `proposal.md`, capability specs, and `.openspec.yaml` for a change
that was implemented without the workflow, from a diff (`--staged`,
`--unstaged`, `--diff <sha>`) and optionally one crystallized change document
(pasted or verified `--document-file`/`--document-hash`). The worker owns the
whole technical procedure and the interview; an accepted dispatchable document
supplies the intent and skips the intent, fixed, adaptive, reconciliation, and
name-confirmation questions, reporting unevidenced intentions as non-normative
gaps. The coordinator owns the questions, the draft validation, and every write
into `openspec/changes/{name}/`. Drafts never travel as message text: only
transfer-file references do. It ends with the `## Ready to Archive` block.

## 1. Start

**Prompts:** Always loaded: 7.0k; with every on-demand file: 7.0k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-backfill.md (0.5k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name backfill, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["backfill/coordinator.md (6.5k) › § Start"]
        S1>"1. Transfer directory<br/>subagent-reports.js open (drafts, kept until § Close)"]
        S1 --> S2>"2. Open the guard window<br/>no-commit-guard snapshot → guard_base"]
        S2 --> S3["🔗 3. Create the worker<br/>sai-backfill-worker (backfill-worker binding: opens its report directory)<br/>creation message: --report-dir · --report-file · chat-language lines ·<br/>--transfer-dir, then arguments_value byte for byte · watch launched"]
    end
    S3 --> RUN[["🔗 § The run (section 2)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class S3 subagent
```

- Why two directories: a replacement's dispose renames the old report directory, while
  the drafts and their references survive into the hand-over.

A transfer or report directory that cannot be opened stops the run before any
dispatch.

> **Links:** [fetch](../skills/fetch.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 6.5k; with every on-demand file: 6.5k.

```mermaid
flowchart TD
    subgraph TR["backfill/coordinator.md (6.5k) › § The run"]
        RC>"receive --path &lt;expected file&gt; --command backfill<br/>resolved_change_name → {name}"]
        RC --> G1>"Guard: verify the window (no-commit-guard § Window pairing)"]
        G1 --> ST{"Report status"}
        ST -->|needs_input| NI{"¶ Needs input<br/>options?"}
        NI -->|"with options"| PK(["Native picker, summary before it<br/>unmatched free text re-asked;<br/>generic intent-capture free text = the statement"])
        NI -->|"without options"| TX(["Plain text once, end the turn"])
        PK & TX --> FW["Forward the exact answer to the same worker<br/>(new guard window)"]
        FW --> RC
        ST -->|"completed with draft_references"| VAL[["🔗 § Validation and execution (section 3)"]]
        ST -->|"stop text or failed"| STOP[["§ Close: print the summary verbatim, no write"]]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FW subagent
```

The guard is verified before presenting a `needs_input` report and before acting on
a run-closing report, as `no-commit-guard.md` § Window pairing says; the card adds
no boundary of its own. An accepted document bypasses intent capture and the
interview; the coordinator presents only diff-source selection and spec-conflict
confirmation, and generic backfill keeps the intent choice and its free-text
channel.

> **Links:** [section 3](#3-validation-and-execution)

## 3. Validation and execution

**Prompts:** Always loaded: 6.5k; with every on-demand file: 6.5k.

```mermaid
flowchart TD
    subgraph VE["backfill/coordinator.md (6.5k) › § The run › § Validation and execution"]
        V1>"1. validate-backfill-drafts.js validate<br/>references · allow-list · canonical form ·<br/>delta headers and MODIFIED scenarios · OpenSpec CLI → fingerprint"]
        V1 -->|"draft failure"| V3["Return the result to the same worker<br/>(draft obstacle attempt)"]
        V3 --> V1
        V1 -->|"openspec-cli-unavailable"| FM(["Force majeure: escalate at once"])
        V1 -->|"delta-headers-incomplete"| TS(["Tooling stop, no write"])
        V1 -->|"ok: true"| V2>"2. validate-backfill-drafts.js write --fingerprint<br/>→ dispose the worker"]
        V2 -->|"failed before the first write"| V1
    end
    V2 --> CL
    subgraph CLS["backfill/coordinator.md (6.5k) › § Close"]
        CL["Dispose · one batch: close transfer + report dirs · remove validation projects"]
        CL --> OUT["🔗 Summary · Backfill complete in openspec/changes/{name}/.<br/>§ Ready to Archive → /sai-archive {name}"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class V3 subagent
```

The Direct Build route of the same worker (prepare, then an execute order) is driven by the
[Direct Build coordinator](../coordinators/direct-build-run.md), which does not load
this card.

> **Links:** [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [Direct Build coordinator](../coordinators/direct-build-run.md) ·
> [`/sai-archive`](sai-archive.md) (the handoff)

## Obstacles

`worker` (no valid report, a silent worker, drift) and `draft` (a set that
`validate` rejects, and each corrected result), each with a budget of 3 attempts
in the conversation. A transfer directory that cannot open, a
`delta-headers-incomplete` result, and a worker that reports the transfer helper
blocked are stops; `openspec-cli-unavailable` is force majeure, with the option to
install or restore the CLI. A replaced worker's hand-over carries the original
arguments and `--transfer-dir`, the answers, the confirmed name, the latest
references, and the symptom.

## Load tree

Root: `commands/claude/sai-backfill.md`, installed as `commands/sai-backfill.md`. Always loaded: 62.5k; with every on-demand file: 82.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 18 nodes, 5 conditional, 2 skills, 0 unresolved, 82.1k chars
commands/sai-backfill.md  (0.5k)
  [skill] fetch
  sai/commands/backfill/coordinator.md  (6.5k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/no-commit-guard.md  (11.0k)
    sai/orchestration/workers/bindings/backfill-worker.md  (1.8k)
      sai/policies/subagent-coordinator.md  (10.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
    sai/policies/chat-language.md  (3.1k)
    sai/policies/backfill-draft-validation.md  (3.7k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/tool-results.md  (3.2k)
```

```mermaid
flowchart LR
    N0["commands/sai-backfill.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/backfill/coordinator.md (6.5k)<br/>backfill card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/tool-source.md (1.6k)"]
        N9["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N10["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N11["🔗 orchestration/workers/bindings/backfill-worker.md (1.8k)<br/>binding: creates sai-backfill-worker"]
        N12["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N16["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N17["policies/backfill-draft-validation.md (3.7k)<br/>draft CLI validation"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N13["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N14["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N15["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N18["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N19["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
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
    N2 --> N11
    N11 --> N12
    N12 -.->|"progress report to a step machine"| N13
    N13 --> N14
    N11 -.->|"route query answers opencode"| N15
    N2 --> N16
    N2 --> N17
    N2 -.->|"before an improvised hand-back"| N18
    N2 -.->|"before reading a tool result"| N19
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N13,N14,N15,N18,N19 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md)

## Links

| Node | Page |
|---|---|
| `sai-backfill-worker` | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| Direct Build coordinator (prepare and execute route) | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `/sai-archive` (the handoff) | [commands/sai-archive.md](sai-archive.md) |

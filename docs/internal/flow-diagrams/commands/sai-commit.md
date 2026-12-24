# `/sai-commit`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 50.9k; with every on-demand file: 73.7k. |
| Wrappers | `commands/claude/sai-commit.md`, `commands/opencode/sai-commit.md` |
| Card | `sai/commands/commit/coordinator.md` (only this command loads it) |
| Worker | [`sai-commit-worker`](../workers/sai-commit-worker.md) (`commit/worker.md`) |
| Tool | `sai/tools/commit.js` (`collect` by the worker, `apply --report` by the coordinator) |
| State | conversation only: no `sai-state` session; the attempts per obstacle (`worker`, `commit-tool`). `Allow on this session` authorizes this commit like `yes`; the grant ends with the invocation |
| User page | [`docs/commands/sai-commit.md`](../../../commands/sai-commit.md) |

## Role

Commits the staged changes with a Conventional Commits message the user
authorized. The worker reads the staged state, drafts the message, and asks every
question through its report; the coordinator presents the questions unchanged
and runs the only mutation, `commit.js apply`, after an authorized answer. It
never stages, unstages, pushes, or bypasses hooks, and needs no OpenSpec.

## 1. Start

**Prompts:** Always loaded: 5.7k; with every on-demand file: 5.7k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-commit.md (0.5k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name commit, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> CL
    subgraph ST["commit/coordinator.md (5.1k)"]
        CL["¶ Chat language<br/>project-settings.js get explore.chatPublicLanguage"]
        CL --> S1["§ Start › 1. Keep arguments_value byte for byte<br/>(read only whether --allow-attribution was typed)"]
        S1 --> S2>"2. Open the guard window<br/>no-commit-guard snapshot → guard_base"]
        S2 --> S3["🔗 3. Create the worker<br/>commit-worker binding: subagent-reports.js open → report directory,<br/>then sai-commit-worker with --report-dir · --report-file, then arguments_value · watch launched"]
        S3 -->|"directory cannot open"| E1["Stop before the dispatch with the error<br/>(subagent-coordinator § Directory)"]
    end
    S3 --> RUN[["🔗 § The run (section 2)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class S3 subagent
```

> **Links:** [fetch](../skills/fetch.md) ·
> [sai-commit-worker](../workers/sai-commit-worker.md) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 5.1k; with every on-demand file: 5.1k.

```mermaid
flowchart TD
    subgraph TR["commit/coordinator.md (5.1k) › § The run"]
        RC>"receive --path &lt;expected file&gt; --command commit"]
        RC --> ST{"Report status"}
        ST -->|needs_input| NI(["¶ Needs input<br/>print summary, then the picker:<br/>pushed amend · sensitive files · authorization (yes / no / Allow on this session)"])
        NI --> FW["Forward the chosen value to the same worker"]
        FW --> RC
        ST -->|"completed after no"| NO["Print the summary (message ready to copy), close"]
        ST -->|"completed after yes or Allow on this session"| AP>"¶ Execution<br/>commit.js apply --report &lt;accepted report&gt;<br/>[--allow-attribution]"]
        AP -->|"success"| OK["Show SHA and subject"]
        AP -->|"sensitive-file block"| SQ(["Confirm detected_sensitive_files"])
        SQ -->|yes| AP2>"apply once more with --acknowledge-secrets &lt;that list&gt;"]
        AP -->|"validation violations"| VV["Print them with the summary, no commit"]
    end
    OK & AP2 --> CL[["🔗 § Close (section 3)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FW subagent
```

`apply --report` reads the message, the amend flag, and the confirmed
sensitive-file list from the accepted report; no message file is written.
`--allow-attribution` passes to `apply` only when the user typed it in this
invocation or asked for AI credit in a reply during the run; the coordinator
verifies that itself, with the rule stated in its card. The guard window wraps
every worker stretch under `no-commit-guard.md` § Window pairing, and the commit
runs after the verify of the result that carried the authorization, outside every
window.

> **Links:** [section 3](#3-obstacles-and-close)

## 3. Obstacles and close

At the first obstacle the coordinator loads `obstacle-escalation.md` (3 attempts
each, kept in the conversation): `worker` (a worker report or a worker failure)
and `commit-tool` (`commit.js` failing outside the planned stops). Invalid
reports follow `subagent-coordinator.md`; a replacement worker receives a
hand-over in its creation message (original `arguments_value`, answers so far,
symptom). The questions, a declined answer, and validation violations are
planned stops.

The worker is disposed before the closing text, then the report directory closes
(unless an unresolved obstacle keeps it).

| Outcome | Last lines |
|---|---|
| Commit executed | Worker summary verbatim, SHA and subject, then `Commit done.` |
| Declined, nothing staged, validation violations, stop | Worker summary or stop text, no completion literal, no git mutation |

## Load tree

Root: `commands/claude/sai-commit.md`, installed as `commands/sai-commit.md`. Always loaded: 50.9k; with every on-demand file: 73.7k.

Raw `fetch.js` output:

```text
graph: 1 entries, 16 nodes, 5 conditional, 3 skills, 0 unresolved, 73.8k chars
commands/sai-commit.md  (0.5k)
  [skill] fetch
  sai/commands/commit/coordinator.md  (5.1k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/no-commit-guard.md  (11.0k)
    sai/policies/chat-language.md  (3.1k)
    sai/orchestration/workers/bindings/commit-worker.md  (1.8k)
      sai/policies/subagent-coordinator.md  (10.1k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-commit.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/commit/coordinator.md (5.1k)<br/>commit card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/tool-source.md (1.6k)"]
        N10["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N11["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N12["🔗 orchestration/workers/bindings/commit-worker.md (1.8k)<br/>binding: creates sai-commit-worker"]
        N13["policies/subagent-coordinator.md (10.1k)<br/>run, receive, and dispose workers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N14["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N15["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N16["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N17["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N18["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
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
    N2 --> N11
    N2 --> N12
    N12 --> N13
    N13 -.->|"progress report to a step machine"| N14
    N14 --> N15
    N12 -.->|"route query answers opencode"| N16
    N2 -.->|"before an improvised hand-back"| N17
    N2 -.->|"first obstacle, permission denial, or force majeure"| N18
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N14,N15,N16,N17,N18 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-commit-worker](../workers/sai-commit-worker.md)

## Links

| Node | Page |
|---|---|
| `sai-commit-worker` | [workers/sai-commit-worker.md](../workers/sai-commit-worker.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |

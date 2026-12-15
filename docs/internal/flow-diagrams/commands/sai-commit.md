# `/sai-commit`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 95.7k; with every on-demand file: 143.1k. |
| Wrappers | `commands/claude/sai-commit.md`, `commands/opencode/sai-commit.md` |
| Card | `sai/commands/commit/coordinator.md` (only this command loads it) |
| Worker | [`sai-commit-worker`](../workers/sai-commit-worker.md) (`commit/worker.md` → `instructions.md`) |
| Tool | `sai/tools/commit.js` (`collect` by the worker, `apply` by the coordinator) |
| State | conversation only: no `sai-state` session; `session_commit_authorized` (in memory) and the attempts per obstacle (`worker`, `commit-tool`) |
| User page | [`docs/commands/sai-commit.md`](../../../commands/sai-commit.md) |

## Role

Commits the staged changes with a Conventional Commits message the user
authorized. The worker reads the staged state, drafts the message, and asks every
question through its report; the coordinator presents the questions unchanged
and runs the only mutation, `commit.js apply`, after an authorized answer. It
never stages, unstages, pushes, or bypasses hooks, and needs no OpenSpec.

## 1. Start

**Prompts:** Always loaded: 9.3k; with every on-demand file: 9.3k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-commit.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name commit, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> CL
    subgraph ST["commit/coordinator.md (8.7k)"]
        CL["¶ Chat language<br/>project-settings.js get explore.chatPublicLanguage"]
        CL --> S1["§ Start › 1. Keep arguments_value byte for byte<br/>(read only whether --allow-attribution was typed)"]
        S1 --> S2>"2. subagent-reports.js open → report directory"]
        S2 -->|"cannot open"| E1["Print the error, end (staged changes untouched)"]
        S2 --> S3>"3. Open the guard window<br/>no-commit-guard snapshot → guard_base"]
        S3 --> S4["🔗 4. Create the worker<br/>sai-commit-worker (commit-worker binding, § Coordinator cycle)<br/>creation message: --report-dir, then arguments_value · watch launched"]
    end
    S4 --> RUN[["🔗 § The run (section 2)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class S4 subagent
```

> **Links:** [fetch](../skills/fetch.md) ·
> [sai-commit-worker](../workers/sai-commit-worker.md) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 8.7k; with every on-demand file: 8.7k.

```mermaid
flowchart TD
    subgraph TR["commit/coordinator.md (8.7k) › § The run"]
        RC>"receive --kind terminal --command commit"]
        RC --> ST{"Report status"}
        ST -->|needs_input| G1>"¶ Guard: verify the window"]
        G1 --> NI(["¶ Needs input<br/>print summary, then the picker:<br/>pushed amend · sensitive files · authorization (yes / no / Allow on this session)"])
        NI -->|"session_commit_authorized"| AUTO["Answer yes after printing the summary"]
        NI --> FW["Forward the exact answer to the same worker<br/>(new guard window)"]
        AUTO --> FW
        FW --> RC
        ST -->|"completed after no"| NO["Print the summary (message ready to copy), close"]
        ST -->|"completed after yes or Allow on this session"| G2>"Guard: verify"]
        G2 --> AP>"¶ Execution<br/>commit.js apply --input-file &lt;message&gt;<br/>[--amend] [--allow-attribution] [--acknowledge-secrets]"]
        AP -->|"success"| OK["Show SHA and subject"]
        AP -->|"sensitive-file block"| SQ(["Confirm detected_sensitive_files"])
        SQ -->|yes| AP2>"apply once more with that list"]
        AP -->|"validation violations"| VV["Print them with the summary, no commit"]
        RC -.-> UD["¶ Writable paths of the watch<br/>[] input file; one watch kept until the dispose"]
    end
    OK & AP2 --> CL[["🔗 § Close (section 3)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FW subagent
```

`--allow-attribution` passes to `apply` only when the user typed it in this
invocation or asked for AI credit in a reply during the run; the coordinator
verifies that itself (`commit-rules.md` § Attribution). The commit runs after
the verify of the result that carried the authorization, outside every guard
window.

> **Links:** [section 3](#3-obstacles-and-close)

## 3. Obstacles and close

Obstacles follow `obstacle-escalation.md`, 3 attempts each, kept in the
conversation: `worker` (an invalid or missing report, silence, drift)
and `commit-tool` (`commit.js` failing outside the planned stops). A first
invalid report goes back to the same worker; a second consecutive one replaces
it with a hand-over (original `arguments_value`, answers so far, symptom). The
questions, a declined answer, and validation violations are planned stops.

The worker is disposed at its last use, then the report directory closes
(unless an unresolved obstacle keeps it).

| Outcome | Last lines |
|---|---|
| Commit executed | Worker summary verbatim, then `Commit done.` |
| Declined, nothing staged, validation violations, stop | Worker summary or stop text, no completion literal, no git mutation |

## Load tree

Root: `commands/claude/sai-commit.md`, installed as `commands/sai-commit.md`. Always loaded: 95.7k; with every on-demand file: 143.1k.

Raw `fetch.js` output:

```text
graph: 1 entries, 21 nodes, 7 conditional, 3 skills, 0 unresolved, 143.1k chars
commands/sai-commit.md  (0.6k)
  [skill] fetch
  sai/commands/commit/coordinator.md  (8.7k)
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
    sai/policies/command-execution.md  (5.1k)
    sai/policies/no-commit-guard.md  (11.0k)
    sai/policies/commit-rules.md  (10.2k)
    sai/policies/chat-language.md  (3.0k)
    sai/orchestration/workers/bindings/commit-worker.md  (3.4k)
      sai/policies/worker-lifecycle.md  (17.5k)
      ? sai/policies/opencode-dispatch.md  (7.3k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
```

```mermaid
flowchart LR
    N0["commands/sai-commit.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/commit/coordinator.md (8.7k)<br/>commit card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N9["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N15["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N16["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N17["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N18["policies/commit-rules.md (10.2k)<br/>commit message rules"]
        N19["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N20["🔗 orchestration/workers/bindings/commit-worker.md (3.4k)<br/>binding: creates sai-commit-worker"]
        N21["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N11["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N12["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N13["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N14["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N22["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N23["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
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
    N2 --> N19
    N2 --> N20
    N20 --> N21
    N20 -.->|"route query answers opencode"| N22
    N2 -.->|"before an improvised hand-back"| N23
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N11,N12,N13,N14,N22,N23 lazy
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
| `/sai-archive` (reuses the sensitive-file heuristic in its gate) | [commands/sai-archive.md](sai-archive.md) |

# `/sai-status`

| | |
|---|---|
| Kind | Command (main session follows its body card; no worker) |
| Size | Always loaded: 26.1k; with every on-demand file: 34.3k. |
| Wrappers | `commands/claude/sai-status.md`, `commands/opencode/sai-status.md` |
| Card | `sai/commands/status/body.md` (only this command loads it) |
| Tools | `sai/tools/change-picker.js resolve --bulk-option`, `sai/tools/status.js` (`panel`, `bulk`) |
| State | none: read-only, writes nothing |
| User page | [`docs/commands/sai-status.md`](../../../commands/sai-status.md) |

## Role

A read-only progress panel for one OpenSpec change (the 8 `sai-workflow`
artifacts, specs approval, task progress, a next-command hint), or a bulk table
of every active change. The card resolves the change name with
`change-picker.js` (plus `See all`); `status.js` renders everything, and the
session prints its text.

## 1. Flow

**Prompts:** Always loaded: 24.5k; with every on-demand file: 24.5k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-status.md (0.5k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name status, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> H
    subgraph BD["status/body.md (3.2k) › § Goal"]
        H["header loads: public-chat.md (4.4k), chat-language.md (3.1k),<br/>tool-resolution.md (7.8k) (+ tool-call-notes.md (2.7k)), remember.md (2.8k)"]
        H --> CL["¶ Chat language<br/>project-settings.js get"]
    end
    CL --> R
    subgraph S1["status/body.md (3.2k) › § Step 1 — Resolve the change"]
        R>"change-picker.js resolve &lt;arguments_value&gt; --bulk-option --json"]
        R -->|"supplied"| NAME["Resolved name"]
        R -->|"exit 1: no-active-changes"| E1["🔗 No active changes found. Run /sai-explore to create one. (stop)"]
        R -->|"confirm"| Q1(["Use change '{name}'? yes / no"])
        Q1 -->|yes| NAME
        Q1 -->|other| E2["Stop, no name"]
        R -->|"select"| Q2(["See all, or which change?<br/>See all + one option per change"])
        Q2 -->|change| NAME
        Q2 -->|"See all"| BULK["&gt; BULK-MODE ACTIVE"]
        Q2 -->|"no match"| Q2
    end
    NAME --> PN
    BULK --> BK
    subgraph S2["status/body.md (3.2k) › § Step 2 — Print the status"]
        PN>"Panel mode<br/>status.js panel &lt;name&gt; --json → print panel"]
        BK>"Bulk mode<br/>status.js bulk --json → print table"]
    end
    PN & BK -->|"exit 2: stderr"| STOP["Report and stop"]
```

Exit 2 of the change-picker tool reports as is and prints no stop literal. An
error or unexpected condition closes through `obstacle-escalation.md` §
Escalate to the user (`Fetch?`).

> **Links:** [fetch](../skills/fetch.md) ·
> [`/sai-explore`](sai-explore.md) (the stop text's next step)

## Load tree

Root: `commands/claude/sai-status.md`, installed as `commands/sai-status.md`. Always loaded: 26.1k; with every on-demand file: 34.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 10 nodes, 2 conditional, 2 skills, 0 unresolved, 34.3k chars
commands/sai-status.md  (0.5k)
  [skill] fetch
  sai/commands/status/body.md  (3.2k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/chat-language.md  (3.1k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-status.md (0.5k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/status/body.md (3.2k)<br/>status card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N5["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N6["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N7["policies/tool-source.md (1.6k)"]
        N8["policies/remember.md (2.8k)<br/>standing session rules"]
        N9["🔗 token-efficient-languages skill"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N11["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N5 --> N6
    N5 --> N7
    N2 --> N8
    N8 --> N9
    N2 -.->|"before an improvised hand-back"| N10
    N2 -.->|"a stop on an error"| N11
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N11 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `/sai-explore` | [commands/sai-explore.md](sai-explore.md) |

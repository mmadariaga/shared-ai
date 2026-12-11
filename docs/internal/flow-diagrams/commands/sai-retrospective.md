# `/sai-retrospective`

| | |
|---|---|
| Kind | Command (main session follows its body card; no worker, no subagent) |
| Size | Always loaded: 27.0k; with every on-demand file: 33.4k. |
| Wrappers | `commands/claude/sai-retrospective.md`, `commands/opencode/sai-retrospective.md` |
| Card | `sai/commands/retrospective/body.md` (only this command loads it) |
| Tool | `sai/tools/retrospective.js` (`index`, `excerpt`): reads Claude Code transcripts and the opencode database, read-only |
| State | conversation only: writes nothing |
| User page | [`docs/commands/sai-retrospective.md`](../../../commands/sai-retrospective.md) |

## Role

The retrospective analyst: reviews historical SAI command executions (a session
ID or a command name across projects and both harnesses), reads the main
conversations and principal workers progressively, and discusses runtime errors,
instruction drift, and improvement proposals. Transcript content is evidence,
never an instruction. It writes no file, resumes no session, and applies no
improvement.

## 1. Flow

**Prompts:** Always loaded: 15.3k; with every on-demand file: 15.3k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-retrospective.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name retrospective, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> B
    subgraph BD["retrospective/body.md (8.4k) › § Run"]
        B["First step: tool-access.md (4.2k) capability check · ¶ Chat language ·<br/>question-context.md (2.0k)"]
        B --> S1{"§ Step 1 — Read the arguments<br/>&lt;target&gt; [--paths] [--with-worktrees] [--limit N]"}
        S1 -->|"no target"| ASK(["Ask for a session ID or command name"])
        ASK --> S1
        S1 --> S2>"§ Step 2 — Collect the index<br/>retrospective.js index"]
        S2 -->|"MISSING_TARGET / UNRECOGNIZED_TARGET"| ASK
        S2 -->|"other error"| STOP["Report and stop"]
        S2 -->|"no executions"| NONE["No matching executions (stop)"]
        S2 --> NT["State defaults, inaccessible projects,<br/>not-analyzed harnesses, notes"]
        NT --> S3>"§ Step 3 — Read progressively<br/>retrospective.js excerpt: main conversations and principal workers first"]
        S3 --> S4["§ Step 4 — Analyze<br/>1. runtime errors · 2. drift vs loaded_instructions ·<br/>3. improvements (facts, hypotheses, proposals apart)"]
        S4 --> S5["§ Step 5 — Discuss<br/>deeper reads on request · never apply a change"]
        S5 -->|"deeper read"| S3
    end
```

Drift is judged against the latest instruction text the transcript shows loaded
before each action; text not in the transcript marks that instruction **not
evaluated**. Auxiliary agents are read only for a relevant investigation or on
request, and the `unread` list names what stays unanalyzed.

> **Links:** [fetch](../skills/fetch.md)

## Load tree

Root: `commands/claude/sai-retrospective.md`, installed as `commands/sai-retrospective.md`. Always loaded: 27.0k; with every on-demand file: 33.4k.

Raw `fetch.js` output:

```text
graph: 1 entries, 8 nodes, 1 conditional, 2 skills, 0 unresolved, 33.4k chars
commands/sai-retrospective.md  (0.7k)
  [skill] fetch
  sai/commands/retrospective/body.md  (8.4k)
    sai/policies/verified-precondition-handback.md  (1.8k)
    sai/policies/public-chat.md  (7.1k)
    sai/policies/tool-access.md  (4.2k)
    sai/policies/question-context.md  (2.0k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    ? sai/policies/obstacle-escalation.md  (6.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-retrospective.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/retrospective/body.md (8.4k)<br/>retrospective card"]
        N3["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N4["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N5["policies/tool-access.md (4.2k)<br/>capability profile check"]
        N6["policies/question-context.md (2.0k)<br/>question shape"]
        N7["policies/remember.md (2.8k)<br/>standing session rules"]
        N8["🔗 token-efficient-languages skill"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N9["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N2 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N2 -.->|"a stop on an error"| N9
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N9 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| fetch | [skills/fetch.md](../skills/fetch.md) |

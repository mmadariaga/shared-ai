# `from-backlog` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/from-backlog`) |
| Size | Always loaded: 5.0k; with every on-demand file: 5.0k. |
| Sources | `skills/universal/from-backlog/SKILL.md`, `providers/registry.json` + provider references |
| Tool | `sai/tools/from-backlog.js` (`resolve`, provider read operations) |
| Wrappers | `commands/{claude,opencode}/from-backlog.md` (read the SKILL.md and follow it) |
| User page | [`docs/commands/from-backlog.md`](../../../commands/from-backlog.md) |

## Role

Loads one PBI / issue / ticket into the conversation, read-only, and reports it
loaded. It assesses nothing and starts nothing: the command that uses the
loaded item (for example `/sai-explore` issue intake) owns what happens next.
Runs only on explicit user invocation, or as the import continuation of
`/from-next-backlog-item`.

## Flow

**Prompts:** Always loaded: 5.0k; with every on-demand file: 5.0k.

```mermaid
flowchart TD
    subgraph SK["skills/universal/from-backlog/SKILL.md (5.0k)"]
        R1>"<b>§ 1. Identify the reference</b><br/>from-backlog.js resolve &lt;registry&gt; --input-file"]
        R1 --> RS{"status"}
        RS -->|needs_input| ASK(["Ask for the missing components"]) --> R1
        RS -->|rejected| REJ["Explain the failed check, stop"]
        RS -->|resolved| PRV["Load only the returned provider's instructions"]
        PRV --> R2>"<b>§ 2. Retrieve the content</b><br/>provider read operation"]
        R2 --> FIT{"Title, description, comments<br/>fit the remaining context?"}
        FIT -->|no| CH(["Agree lossless chunked delivery"])
        FIT -->|yes| R3
        CH --> R3["<b>§ 3. Report the item loaded</b><br/>canonical link, state, full text"]
    end
    R3 --> CALLER["Caller decides the next step<br/>(no analysis, no explorer)"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class PRV lazy
```

## Two ways SAI uses it

**Prompts:** Always loaded: 15.1k; with every on-demand file: 15.1k.

```mermaid
flowchart LR
    subgraph SKILL["Skill flow (this page)"]
        U["User: /from-backlog &lt;ref&gt;"] --> FB["from-backlog SKILL.md (5.0k)"]
        NX["🔗 /from-next-backlog-item"] --> FB
    end
    subgraph TOOL["Tool and providers only (no skill flow)"]
        IUI["explore steps/issue-url-import.md (3.6k)"] --> II>"issue-import.js explore<br/>require('./from-backlog')"]
        PII["plan/issue-import.md (6.6k)"] --> II2>"issue-import.js<br/>registry skills/from-backlog/providers"]
    end
    FB --> REG[("providers/registry.json")]
    II --> REG
    II2 --> REG
```

> **Links:** [from-next-backlog-item](from-next-backlog-item.md)

## Callers

| Caller | How | Where |
|---|---|---|
| [`/sai-explore`](../commands/sai-explore.md) | A deferred `/from-backlog <url>` message runs under the explore contract; ending in a report is not *leaving* | `body.md` § Load receipt › ¶ Deferred messages, `instructions.md` rule 4 |
| [`/sai-explore`](../commands/sai-explore.md) | Issue URL import reuses the tool and the registry, not the skill | `steps/issue-url-import.md` |
| [`/sai-plan`](../commands/sai-plan.md) | Same reuse for an issue URL argument | `sai/commands/plan/issue-import.md` |
| [`/from-next-backlog-item`](from-next-backlog-item.md) | Import continuation after its selector | `skills/universal/from-next-backlog-item/` |

The loaded item then enters `/sai-explore` through `steps/issue-intake.md`
(section 3.2 of the explore page).

## Load tree

Root: `skills/universal/from-backlog/SKILL.md`, installed as `skills/from-backlog/SKILL.md`. Always loaded: 5.0k; with every on-demand file: 5.0k.

Raw `fetch.js` output:

```text
skills/from-backlog/SKILL.md  (5.0k)
```

```mermaid
flowchart LR
    N0["skills/from-backlog/SKILL.md (5.0k)"]
```

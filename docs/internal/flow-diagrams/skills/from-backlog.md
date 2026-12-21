# `from-backlog` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/from-backlog`) |
| Size | Always loaded: 4.4k; with every on-demand file: 4.4k. |
| Sources | `skills/universal/from-backlog/SKILL.md`, `providers/registry.json` (passed to the tool, never read) + `providers/{github,gitlab,azuredevops}.md` |
| Tool | `sai/tools/from-backlog.js` (`read`; `resolve` and `detect` used by `issue-import.js`) |
| Wrappers | `commands/{claude,opencode}/from-backlog.md` (read the SKILL.md and follow it) |
| User page | [`docs/commands/from-backlog.md`](../../../commands/from-backlog.md) |

## Role

Loads one PBI / issue / ticket into the conversation, read-only, and reports it
loaded. It assesses nothing and starts nothing: the command that uses the
loaded item (for example `/sai-explore` issue intake) owns what happens next.
Runs only on explicit user invocation, or as the import continuation of
`/from-next-backlog-item`.

## Flow

**Prompts:** Always loaded: 4.4k; with every on-demand file: 6.5k.

```mermaid
flowchart TD
    subgraph SK["skills/universal/from-backlog/SKILL.md (4.4k)"]
        R1>"<b>§ 1. Identify the reference</b><br/>from-backlog.js read &lt;registry&gt; --input-file<br/>(resolves, then reads)"]
        R1 --> RS{"status"}
        RS -->|needs_input| ASK(["Ask for the missing components"]) --> R1
        RS -->|"error (exit 2)"| REJ["Explain the failed check, stop"]
        RS -->|"complete, incomplete, or provider error"| PRV["Load only the returned provider's instructions<br/>providers/github.md (0.4k) · gitlab.md (0.8k) · azuredevops.md (0.9k)"]
        PRV --> R2{"<b>§ 2. Retrieve the content</b><br/>read status"}
        R2 -->|"incomplete"| INC(["Report retrieved and missing parts;<br/>agree retry or stop"])
        R2 -->|"provider error"| ERR["Explain the established failure, stop"]
        R2 -->|"complete"| FIT{"Title, description, comments<br/>fit the remaining context?"}
        FIT -->|no| CH(["Agree lossless chunked delivery"])
        FIT -->|yes| R3
        CH --> R3["<b>§ 3. Report the item loaded</b><br/>canonical link, state, full text"]
    end
    R3 --> CALLER["Caller decides the next step<br/>(no analysis, no explorer)"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class PRV lazy
```

## Two ways SAI uses it

**Prompts:** Always loaded: 10.5k; with every on-demand file: 10.5k.

```mermaid
flowchart LR
    subgraph SKILL["Skill flow (this page)"]
        U["User: /from-backlog &lt;ref&gt;"] --> FB["from-backlog SKILL.md (4.4k)"]
        NX["🔗 /from-next-backlog-item"] --> FB
    end
    subgraph TOOL["Tool and providers only (no skill flow)"]
        IUI["explore steps/issue-url-import.md (2.4k)"] --> II>"issue-import.js explore<br/>require('./from-backlog')"]
        PII["plan/issue-import.md (3.7k)"] --> II2>"issue-import.js<br/>registry skills/from-backlog/providers"]
    end
    FB --> REG[("providers/registry.json")]
    II --> REG
    II2 --> REG
```

> **Links:** [from-next-backlog-item](from-next-backlog-item.md)

## Callers

| Caller | How | Where |
|---|---|---|
| [`/sai-explore`](../commands/sai-explore.md) | A `/from-backlog <url>` message runs under the explore contract; ending in a report is not *leaving* | `instructions.md` rule 3 |
| [`/sai-explore`](../commands/sai-explore.md) | Issue URL import reuses the tool and the registry, not the skill | `steps/issue-url-import.md` |
| [`/sai-plan`](../commands/sai-plan.md) | Same reuse for an issue URL argument | `sai/commands/plan/issue-import.md` |
| [`/from-next-backlog-item`](from-next-backlog-item.md) | Import continuation after its selector | `skills/universal/from-next-backlog-item/` |

The loaded item then enters `/sai-explore` through `steps/issue-intake.md`
(section 3.2 of the explore page).

## Load tree

Root: `skills/universal/from-backlog/SKILL.md`, installed as `skills/from-backlog/SKILL.md`. Always loaded: 4.4k; with every on-demand file: 4.4k.

Raw `fetch.js` output:

```text
skills/from-backlog/SKILL.md  (4.4k)
```

```mermaid
flowchart LR
    N0["skills/from-backlog/SKILL.md (4.4k)"]
```

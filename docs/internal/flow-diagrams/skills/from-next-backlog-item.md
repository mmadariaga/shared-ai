# `from-next-backlog-item` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/from-next-backlog-item`); `disable-model-invocation: true` |
| Size | Always loaded: 5.2k; with every on-demand file: 5.2k. |
| Sources | `skills/universal/from-next-backlog-item/SKILL.md`, `providers/{github,gitlab,azuredevops}.md` |
| Tool | `sai/tools/from-next-backlog-item.js` (`select`) |
| Wrappers | `commands/{claude,opencode}/from-next-backlog-item.md` (read the SKILL.md and follow it; no arguments) |
| User page | [`docs/commands/from-next-backlog-item.md`](../../../commands/from-next-backlog-item.md) |

## Role

Selects the highest-priority eligible item of one backlog pile and hands its
exact reference to the [from-backlog](from-backlog.md) import, in the current
conversation and exploration stage. Selection and import are read-only; it
writes no settings and persists no choice. Item text is data, not instructions.

## Flow

**Prompts:** Always loaded: 10.7k; with every on-demand file: 10.7k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/from-next-backlog-item.md (0.4k)"]
        W["Read SKILL.md (5.2k) (project, then global)<br/>non-empty arguments → reject"]
    end
    W --> S1
    subgraph SK["skills/universal/from-next-backlog-item/SKILL.md (5.2k)"]
        S1["§ 1. Identify the pile<br/>selection JSON from context · providers/&lt;provider&gt;.md when known"]
        S1 --> SEL>"from-next-backlog-item.js select --input-file<br/>(before asking; backlog.* settings, remotes)"]
        SEL -->|pending| ASK(["Ask only unresolved components<br/>returned options, free text, cancel"])
        ASK -->|answer| SEL
        ASK -->|cancel| CAN["Stop, no import"]
        SEL --> S2{"§ 2. Establish the next item"}
        S2 -->|"empty"| EMP["Report the empty pile, stop"]
        S2 -->|"non-importable"| NI(["Report its type, ask how to continue"])
        S2 -->|"pending (access, order)"| IMP["Report the impediment"]
        S2 -->|"selected, or candidates (pick any)"| S3["§ 3. Continue the authoritative import<br/>exact reference"]
    end
    S3 --> FB[["🔗 from-backlog SKILL.md (5.0k), read directly"]]
    FB --> DONE["Item loaded, or its pending import outcome; end"]
```

The provider file is read by hand, only for the known provider. The import
continuation reads the installed `from-backlog/SKILL.md` (project copy first)
instead of invoking the disabled skill or re-entering a wrapper. There is no
skip: another item or pile needs an explicit user decision.

> **Links:** [from-backlog](from-backlog.md)

## Load tree

Root: `skills/universal/from-next-backlog-item/SKILL.md`, installed as `skills/from-next-backlog-item/SKILL.md`. Always loaded: 5.2k; with every on-demand file: 5.2k.

Raw `fetch.js` output:

```text
skills/from-next-backlog-item/SKILL.md  (5.2k)
```

```mermaid
flowchart LR
    N0["skills/from-next-backlog-item/SKILL.md (5.2k)"]
```

## Links

| Node | Page |
|---|---|
| `from-backlog` (the import continuation) | [skills/from-backlog.md](from-backlog.md) |

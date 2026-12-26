# Start round

| | |
|---|---|
| Kind | Shared policy flow |
| Size | Always loaded: 10.8k; with every on-demand file: 10.8k. |
| Source | `sai/policies/start-round.md` |
| Callers | [`/sai-plan` coordinator](../coordinators/sai-plan.md) § Start round and [`/sai-direct-build` coordinator](../commands/sai-direct-build.md) § Start |
| Harness notes | Claude Code uses `AskUserQuestion`; opencode uses `question`, with the same text and options |

## Role

Asks every pending start-up question of `/sai-plan` and `/sai-direct-build` in one
interruption: the branch, its base and type, the issue assignment (URL form only),
the expert agent answer, and the publication answer. It gathers what the questions
need without writing anything, then applies the answers in a fixed order. A
question that a flag, a project setting, or a recorded answer already settles is
not asked. For document starts the caller resolves `blocked-by.md` first,
including on unattended runs. A blocker stop never enters this round.

## Flow

**Prompts:** Always loaded: 8.4k; with every on-demand file: 8.4k.

```mermaid
flowchart TD
    subgraph SR["start-round.md (8.4k)"]
        G["Gather, no write: current branch, proposed name and bases, assignees, expert and publish settings"]
        G --> Q(["One round: branch with conditional base and type,<br/>assignment (URL only), expert, publication"])
        Q -->|"Direct Build expert question undeliverable"| END["Stop before applying any answers"]
        Q -->|"other missing or cancelled answers"| NO["Negative options"] --> APPLY
        Q -->|"answers collected"| APPLY{"After the round, in order"}
        APPLY -->|"branch yes"| NAME["name and base checks, then create"]
        NAME -->|"check rejected"| FIX(["Repeat only the affected question"]) --> NAME
        NAME -->|"creation failed"| STOP["Show the error and stop: no agent, no assignment, no publication"]
        APPLY -->|"no branch or missing base or required type"| CUR["Continue on the current branch"]
        NAME & CUR --> PUB["Hold the publication authorization of the active branch"]
        PUB --> ASG["Assignment yes: apply it"]
        ASG --> RET["Expert answer kept for the run"]
    end
```

A `/sai-plan` run writes its branch and assignment answers to `start-round.json`
in its run directory before it acts on them, so a resumed run applies an accepted
but unapplied answer without asking again.

> **Links:** [`/sai-plan` coordinator](../coordinators/sai-plan.md) ·
> [`/sai-direct-build` command](../commands/sai-direct-build.md) ·
> [publication answer](publication-answer.md) ·
> [new-change-branch](../skills/new-change-branch.md)

## Load tree

Root: `sai/policies/start-round.md`, installed as `sai/policies/start-round.md`. Always loaded: 10.8k; with every on-demand file: 10.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 2 nodes, 0 conditional, 0 skills, 0 unresolved, 10.7k chars
sai/policies/start-round.md  (8.4k)
  sai/policies/question-rounds.md  (2.4k)
```

```mermaid
flowchart LR
    N0["policies/start-round.md (8.4k)<br/>one start-up question round"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/question-rounds.md (2.4k)"]
    end
    N0 --> N1
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](../coordinators/sai-plan.md) |
| `/sai-direct-build` command | [commands/sai-direct-build.md](../commands/sai-direct-build.md) |
| publication answer | [shared/publication-answer.md](publication-answer.md) |
| new-change-branch | [skills/new-change-branch.md](../skills/new-change-branch.md) |

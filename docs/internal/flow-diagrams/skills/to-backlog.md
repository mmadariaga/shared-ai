# `to-backlog` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/to-backlog`) |
| Size | Always loaded: 12.6k; with every on-demand file: 12.6k. |
| Sources | `skills/universal/to-backlog/SKILL.md`, `create.md`, `update.md`, `slice-set.md`, `prepare-temp.md`, `publication-recovery.md`, `providers/` |
| Tool | `sai/tools/to-backlog.js` (proposal, publish, recover, `inspect-assignment`, `inspect-assignment-set`, `propose-assignment`, …) |
| Wrappers | `commands/{claude,opencode}/to-backlog.md` |
| User page | [`docs/commands/to-backlog.md`](../../../commands/to-backlog.md) |

## Role

Creates a backlog item or updates the originating issue, after explicit
confirmation. A crystallized slice set becomes a parent with one child per
slice. A stored change document is published as it is (title line + body),
never redrafted. The skill never names its caller: a workflow drives it through
**Prepare for a caller** and **Act on a supplied answer**.

## Flow

**Prompts:** Always loaded: 12.6k; with every on-demand file: 51.8k.

```mermaid
flowchart TD
    subgraph SK["skills/universal/to-backlog/SKILL.md (12.6k)"]
        S1{"<b>§ 1. Select create or origin-issue update</b><br/>originating issue?"}
        S1 -->|none| CR[["create.md (2.6k)<br/>destination selection"]]
        S1 -->|one| UP[["update.md (3.2k)<br/>origin resolution, baseline"]]
        S1 -->|ambiguous| AQ(["Ask which origin"]) --> S1
        CR & UP --> SS{"<b>§ 2. Prepare one item</b><br/>crystallized slice set?"}
        SS -->|yes| SET[["slice-set.md (11.2k)"]]
        SS -->|no| DOC{"Stored change document?"}
        DOC -->|yes| PD>"Pass document_file + hash<br/>tool fills title / description"]
        DOC -->|no| DR["Draft from issue-format.md (17.9k)"]
        PD & DR --> PR>"read-only proposal operation<br/>ready (token) / no_changes"]
        PR -->|no_changes| END0["End, nothing written"]
        PR -->|ready| MODE{"Caller mode?"}
        MODE -->|standalone| S3
        MODE -->|"<b>§ Prepare for a caller</b>"| RET["Return the full proposal + question<br/>(publish nothing)"]
        RET -.->|"<b>¶ Act on a supplied answer</b>"| SUP{"Answer binds this exact proposal?"}
        SUP -->|confirm| S4
        SUP -->|cancel| END1["End, no publication"]
        SUP -->|"edit / mismatch"| S3
        S3{"<b>§ 3. Review and confirm</b><br/>auto_approve: true?"}
        S3 -->|yes| S4
        S3 -->|no| CQ(["confirm / edit / cancel"])
        CQ -->|confirm| S4
        CQ -->|edit| PR
        CQ -->|cancel| END1
        S4["<b>§ 4. Publish and report</b><br/>prepare-temp.md (2.0k) → publish once"]
        S4 -->|"failed / uncertain"| REC[["publication-recovery.md (2.5k)<br/>verify, single retry"]]
        S4 -->|ok| LINK["Verified issue link"]
    end
    SET --> SETF
    subgraph SLS["slice-set.md (11.2k)"]
        SETF{"Origin carries a<br/>sai-backlog-slices@1 parent marker?"}
        SETF -->|yes| PSU["<b>§ Published set update</b><br/>query-set-update (composition must match)"]
        SETF -->|no| NEW["New set: query-set<br/>(<b>§ Originating issue</b> becomes the parent)"]
    end
    PSU & NEW --> S3
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CR,UP,SET,DR,S4,REC lazy
    style SLS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Callers

| Caller | How | Where |
|---|---|---|
| User | `/to-backlog`, or a request in their own words | standalone, § 1–4 |
| [`/sai-explore`](../commands/sai-explore.md) | Shared batch backlog question → **Prepare for a caller**; publication approval → **Act on a supplied answer** | `steps/route-selector.md` § Publication approval |
| [`/sai-explore`](../commands/sai-explore.md) | After publication, the issue URLs return into the stored documents | `sai/policies/backlog-origin-transport.md` |
| [`/sai-explore`](../commands/sai-explore.md) | Before the shared batch, one read-only `inspect-assignment-set` over every linked issue (tool only) | `steps/route-selector.md` § Shared batch › ¶ Assignment inspection |
| [Direct Build coordinator](../coordinators/explore-direct-build.md), [`/sai-plan`](../commands/sai-plan.md) (`issue-import.md`) | Assignment at implementation start (tool only) | [backlog implementation start](../shared/backlog-implementation-start.md) |

## Load tree

Root: `skills/universal/to-backlog/SKILL.md`, installed as `skills/to-backlog/SKILL.md`. Always loaded: 12.6k; with every on-demand file: 12.6k.

Raw `fetch.js` output:

```text
skills/to-backlog/SKILL.md  (12.6k)
```

```mermaid
flowchart LR
    N0["skills/to-backlog/SKILL.md (12.6k)"]
```

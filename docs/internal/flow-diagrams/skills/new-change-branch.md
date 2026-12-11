# `new-change-branch` skill

| | |
|---|---|
| Kind | Skill |
| Source | `skills/universal/new-change-branch/SKILL.md` |
| Tool | `sai/tools/new-change-branch.js` (`inspect`, `name`, `base`, `create`) |
| User page | [`docs/commands/new-change-branch.md`](../../../commands/new-change-branch.md) |

## Role

Creates and switches to a local branch named `<type>/<id>_<name>` or
`<type>/<name>` from a selected base. It runs no commit, push, reset, or
deletion; its only remote operation is the fetch of `inspect`.

## Flow

```mermaid
flowchart TD
    subgraph SK["new-change-branch SKILL.md"]
        S1>"§ 1. Inspect and resolve the name<br/>inspect (fetch --prune) → name {type,name,id?}"]
        S1 -->|"invalid / occupied"| S1Q(["Ask for a correction"]) --> S1
        S1 --> MODE{"Caller mode?"}
        MODE -->|standalone| S2
        MODE -->|"§ Prepare for a caller"| PREP["Return the first page of bases + fetch warnings<br/>(create nothing)"]
        PREP -.->|"supplied base"| SB["base {supplied}"]
        S2(["§ 2. Select and resolve the base<br/>current · detected parent · main/master<br/>(paginated, free text)"]) --> B>"base {base} → SHA"]
        SB --> S3
        B --> S3>"§ 3. Create once and verify<br/>create {type,name,id?,base,sha[,require_clean]}"]
        S3 --> V["Verified active branch + HEAD SHA"]
    end
```

## Callers

| Caller | How | Where |
|---|---|---|
| User | `/new-change-branch` | standalone |
| [`/sai-explore`](../commands/sai-explore.md) | After round 2: **Prepare for a caller** (bases); round 3 base answer → supplied base at the branch creation point | `steps/route-selector.md` § Branch creation point, § Slice branch chain (`require_clean: true`) |
| [`/sai-plan`](../coordinators/sai-plan.md) | Start-up questions of an issue URL run | `sai/commands/plan/issue-import.md` |

## Links

| Node | Page |
|---|---|
| `/sai-explore` | [commands/sai-explore.md](../commands/sai-explore.md) |
| `safe-operations` | [skills/safe-operations.md](safe-operations.md) |

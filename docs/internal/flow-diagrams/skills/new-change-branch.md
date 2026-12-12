# `new-change-branch` skill

| | |
|---|---|
| Kind | Skill |
| Size | Always loaded: 8.3k; with every on-demand file: 8.3k. |
| Source | `skills/universal/new-change-branch/SKILL.md` |
| Tool | `sai/tools/new-change-branch.js` (`inspect`, `name`, `base`, `create`) |
| User page | [`docs/commands/new-change-branch.md`](../../../commands/new-change-branch.md) |

## Role

Creates and switches to a local branch named `<type>/<id>_<name>` or
`<type>/<name>` from a selected base. It runs no commit, push, reset, or
deletion; its only remote operation is the fetch of `inspect`.

## Flow

**Prompts:** Always loaded: 8.3k; with every on-demand file: 8.3k.

```mermaid
flowchart TD
    subgraph SK["new-change-branch SKILL.md (8.3k)"]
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
| [`/sai-explore`](../commands/sai-explore.md) | Before the Direct Build batch: **Prepare for a caller** (bases); the batch's base answer → supplied base at the branch creation point | `steps/route-selector.md` § Branch name and base preparation, § Branch creation point, § Slice branch chain (`require_clean: true`) |
| [`/sai-plan`](../commands/sai-plan.md) | Start-up questions of an issue URL run | `sai/commands/plan/issue-import.md` |

## Load tree

Root: `skills/universal/new-change-branch/SKILL.md`, installed as `skills/new-change-branch/SKILL.md`. Always loaded: 8.3k; with every on-demand file: 8.3k.

Raw `fetch.js` output:

```text
skills/new-change-branch/SKILL.md  (8.3k)
```

```mermaid
flowchart LR
    N0["skills/new-change-branch/SKILL.md (8.3k)"]
```

## Links

| Node | Page |
|---|---|
| `/sai-explore` | [commands/sai-explore.md](../commands/sai-explore.md) |
| `safe-operations` | [skills/safe-operations.md](safe-operations.md) |

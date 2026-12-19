# `new-change-branch` skill

| | |
|---|---|
| Kind | Skill |
| Size | Always loaded: 9.3k; with every on-demand file: 9.3k. |
| Source | `skills/universal/new-change-branch/SKILL.md` |
| Tool | `sai/tools/new-change-branch.js` (`inspect`, `preview`, `name`, `base`, `classify`, `create`) |
| User page | [`docs/commands/new-change-branch.md`](../../../commands/new-change-branch.md) |

## Role

Creates and switches to a local branch named `<type>/<id>_<name>` or
`<type>/<name>` from a selected base. It runs no commit, push, reset, or
deletion; its only remote operation is the fetch of `inspect`. A display-only
`preview` formats the same name without Git validation or branch lookup and
accepts the reserved `<id>` placeholder for an issue number that publication
will create.

## Flow

**Prompts:** Always loaded: 9.3k; with every on-demand file: 9.3k.

```mermaid
flowchart TD
    subgraph SK["new-change-branch SKILL.md (9.3k)"]
        S1>"§ 1. Inspect and resolve the name<br/>inspect (fetch --prune) → name {type,name,id?}<br/>preview {type,name,id?}: display-only, no Git validation or lookup"]
        S1 -->|"invalid / occupied"| S1Q(["Ask for a correction"]) --> S1
        S1 --> MODE{"Caller mode?"}
        MODE -->|standalone| S2
        MODE -->|"§ Prepare for a caller"| PREP["Return the first page of bases + fetch warnings<br/>(create nothing)"]
        PREP -.->|"supplied base"| SB["base {supplied}"]
        S2(["§ 2. Select and resolve the base<br/>current · detected parent · main/master<br/>(paginated, free text)"]) --> B>"base {base} → SHA"]
        SB --> S3
        B --> S3>"§ 3. Create once and verify<br/>create {type,name,id?,base,sha[,require_clean]}"]
        S3 --> V["Return verified active branch and exact create result SHA"]
    end
```

## Callers

| Caller | How | Where |
|---|---|---|
| User | `/new-change-branch` | standalone |
| [`/sai-explore`](../commands/sai-explore.md) | Before the Direct Build batch: **Prepare for a caller** (bases). Within the batch, `preview` only for a new branch (`<id>` while publication will create the issue number); after backlog disposition `name` resolves the real name; the batch's base answer → supplied base at the branch creation point | `steps/route-selector.md` § Branch name and base preparation, § Direct Build batch, ¶ Branch identity, § Branch creation point, § Slice branch chain (`require_clean: true`) |
| [`/sai-plan`](../commands/sai-plan.md) | After consent in a fresh issue URL run; use the verified SHA for `base.txt` | `sai/commands/plan/issue-import.md` |

## Load tree

Root: `skills/universal/new-change-branch/SKILL.md`, installed as `skills/new-change-branch/SKILL.md`. Always loaded: 9.3k; with every on-demand file: 9.3k.

Raw `fetch.js` output:

```text
skills/new-change-branch/SKILL.md  (9.3k)
```

```mermaid
flowchart LR
    N0["skills/new-change-branch/SKILL.md (9.3k)"]
```

## Links

| Node | Page |
|---|---|
| `/sai-explore` | [commands/sai-explore.md](../commands/sai-explore.md) |
| `/sai-plan` | [commands/sai-plan.md](../commands/sai-plan.md) |
| `safe-operations` | [skills/safe-operations.md](safe-operations.md) |

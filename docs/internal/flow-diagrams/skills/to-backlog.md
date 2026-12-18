# `to-backlog` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/to-backlog`) |
| Size | Always loaded: 7.4k; with every on-demand file: 64.5k. |
| Sources | `skills/universal/to-backlog/SKILL.md`, `create.md`, `update.md`, `slice-set.md`, `draft.md`, `caller.md`, `publication-recovery.md`, `providers/` |
| Tool | `sai/tools/to-backlog.js` (proposal, publish, recover with `auto_continue`, `inspect-assignment`, `inspect-assignment-set`, `propose-assignment`, …); it reads its own installation's `providers/registry.json` |
| Wrappers | `commands/{claude,opencode}/to-backlog.md` |
| User page | [`docs/commands/to-backlog.md`](../../../commands/to-backlog.md) |

## Role

Creates a backlog item or updates the originating issue, after explicit
confirmation. A crystallized slice set becomes a parent with one child per
slice. A stored change document is published as it is (title line + body),
never redrafted. The skill never names its caller: a workflow drives it through
**Prepare for a caller** and **Act on a supplied answer**, both in `caller.md`.
Adding or changing a provider adapter follows the repository-only contributor
page [`backlog-provider-resolution.md`](../../backlog-provider-resolution.md).

## Flow

**Prompts:** Always loaded: 7.4k; with every on-demand file: 38.1k.

```mermaid
flowchart TD
    subgraph SK["skills/universal/to-backlog/SKILL.md (7.4k)"]
        CM{"Caller mode?"}
        CM -->|"a workflow prepares or answers"| CALL[["caller.md (1.8k)<br/>Prepare for a caller · Act on a supplied answer"]]
        CM -->|standalone| S1
        CALL --> S1
        S1{"<b>§ 1. Select create or origin-issue update</b><br/>originating issue?"}
        S1 -->|none| CR[["create.md (1.3k)<br/>resolve → provider file"]]
        S1 -->|one| UP[["update.md (2.9k)<br/>resolve-origin → provider file, baseline"]]
        S1 -->|ambiguous| AQ(["Ask which origin"]) --> S1
        CR & UP --> SS{"<b>§ 2. Prepare one item</b><br/>crystallized slice set?"}
        SS -->|yes| SET[["slice-set.md (9.8k)"]]
        SS -->|no| DOC{"Stored change document?"}
        DOC -->|yes| PD>"Pass document<br/>tool fills title / description"]
        DOC -->|no| DR[["draft.md (1.5k)<br/>issue-format.md (11.5k)"]]
        PD & DR --> PR>"read-only proposal operation<br/>ready (token) / no_changes"]
        PR -->|no_changes| END0["End, nothing written"]
        PR -->|ready| S3
        S3{"<b>§ 3. Review and confirm</b><br/>branch question · auto_approve: true?"}
        S3 -->|"auto_approve"| S4
        S3 -->|"caller mode"| RET["Return the proposal<br/>(publish nothing)"]
        RET -.->|"supplied answer binds it"| S4
        S3 -->|standalone| CQ(["confirm / edit / cancel"])
        CQ -->|confirm| S4
        CQ -->|edit| PR
        CQ -->|cancel| END1["End, no publication"]
        S4["<b>§ 4. Publish and report</b><br/>prepare-temp.js → receipt → publish once"]
        S4 -->|"failed / uncertain"| REC[["publication-recovery.md (1.9k)<br/>recover with auto_continue:<br/>verify + single retry in one call"]]
        S4 -->|ok| LINK["Verified issue link"]
        REC --> LINK
    end
    SET --> SETF
    subgraph SLS["slice-set.md (9.8k): own review, publication, recovery"]
        SETF{"Origin carries a<br/>sai-backlog-slices@1 parent marker?"}
        SETF -->|yes| PSU["<b>§ Published set update</b><br/>query-set-update → update-set<br/>recover-set-update with auto_continue"]
        SETF -->|no| NEW["<b>§ Originating issue</b> / new set<br/>query-set → publish-set (background)"]
        NEW -->|"partial, uncertain, interrupted"| SREC["recover-set with auto_continue<br/>(publication-recovery.md (1.9k))"]
    end
    PSU & NEW -.->|"approval and receipt by reference"| S3
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CALL,CR,UP,SET,DR,REC lazy
    style SLS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

- Why the slice-set branch only borrows § 3 and § 4 (dotted edge): `slice-set.md` owns its own
  review, confirmation question, publication, and recovery; it takes § 3's approval and
  auto-approve rule and § 4's receipt preparation by reference.
- Why provider files are not drawn as nodes: the tool returns their path (`instructions`), so they
  are not fetch directives and the Load tree cannot list them.

## Callers

| Caller | How | Where |
|---|---|---|
| User | `/to-backlog`, or a request in their own words | standalone, § 1–4 |
| [`/sai-explore`](../commands/sai-explore.md) | Shared batch backlog question → **Prepare for a caller**; publication approval → **Act on a supplied answer** (`caller.md`) | `steps/route-selector.md` § Publication approval |
| [`/sai-explore`](../commands/sai-explore.md) | After publication, the issue URLs return into the stored documents | `sai/policies/backlog-origin-transport.md` |
| [`/sai-explore`](../commands/sai-explore.md) | Before the shared batch, one read-only `inspect-assignment-set` over every linked issue (tool only) | `steps/route-selector.md` § Shared batch › ¶ Assignment inspection |
| [Direct Build coordinator](../coordinators/explore-direct-build.md) | Assignment at slice start: `inspect-assignment-set`, `apply-assignment` (tool only) | `steps/backlog-assignment.md` |
| [`/sai-plan`](../commands/sai-plan.md) | Assignment of an imported issue: `inspect-assignment`, `apply-assignment` (tool only) | `plan/issue-import.md` ¶ Assignment |

## Load tree

Root: `skills/universal/to-backlog/SKILL.md`, installed as `skills/to-backlog/SKILL.md`. Always loaded: 7.4k; with every on-demand file: 64.5k.

Raw `fetch.js` output:

```text
skills/to-backlog/SKILL.md  (7.4k)
  ? skills/to-backlog/caller.md  (1.8k)
  ? skills/to-backlog/create.md  (1.3k)
  ? skills/to-backlog/update.md  (2.9k)
  ? skills/to-backlog/slice-set.md  (9.8k)
  ? skills/to-backlog/draft.md  (1.5k)
    ? sai/policies/issue-format.md  (11.5k)
      ? sai/policies/tool-results.md  (3.0k)
      ? sai/policies/change-document-format.md  (7.1k)
        ? sai/policies/block-hygiene-judgment.md  (3.4k)
          ? sai/policies/stage-machine-documents.md  (4.3k)
            ? sai/policies/stage-machine.md  (5.9k)
              ? sai/policies/tool-call-notes.md  (2.7k)
  ? skills/to-backlog/publication-recovery.md  (1.9k)
```

```mermaid
flowchart LR
    N0["skills/to-backlog/SKILL.md (7.4k)"]
    subgraph ONDEMAND["On demand (Fetch?)"]
        N1["skills/to-backlog/caller.md (1.8k)<br/>caller mode"]
        N2["skills/to-backlog/create.md (1.3k)<br/>creation branch"]
        N3["skills/to-backlog/update.md (2.9k)<br/>origin-issue update branch"]
        N4["skills/to-backlog/slice-set.md (9.8k)<br/>slice-set branch"]
        N5["skills/to-backlog/draft.md (1.5k)<br/>drafting overlay"]
        N6["policies/issue-format.md (11.5k)<br/>backlog issue format"]
        N7["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N8["policies/change-document-format.md (7.1k)<br/>change document format"]
        N9["policies/block-hygiene-judgment.md (3.4k)<br/>flagged-line verdicts"]
        N10["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N11["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N12["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N13["skills/to-backlog/publication-recovery.md (1.9k)<br/>verify and retry once"]
    end
    N0 -.->|"a workflow prepares or hands an answer"| N1
    N0 -.->|"no originating issue"| N2
    N0 -.->|"one originating issue"| N3
    N0 -.->|"crystallized slice set"| N4
    N0 -.->|"no stored change document"| N5
    N5 --> N6
    N6 -.->|"before reading a tool result"| N7
    N6 -.->|"compose, amend, or verify a change document"| N8
    N8 -.->|"a check flags a line"| N9
    N9 -.->|"document registration, amendment, or export"| N10
    N10 --> N11
    N11 --> N12
    N0 -.->|"failed or uncertain creation"| N13
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N1,N2,N3,N4,N5,N6,N7,N8,N9,N10,N11,N12,N13 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

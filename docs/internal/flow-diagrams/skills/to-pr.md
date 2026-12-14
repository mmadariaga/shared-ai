# `to-pr` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/to-pr`) |
| Size | Always loaded: 21.1k; with every on-demand file: 21.1k. |
| Sources | `skills/universal/to-pr/SKILL.md`, `description-format.md`, `providers/` |
| Tool | `sai/tools/to-pr.js` (`collect`, `resolve`, `destination`, `query`, `push-query`, `push`, `prepare`, `publish`, `recover`, `resume`, `plan-query`, `plan-commit`) |
| Wrappers | `commands/{claude,opencode}/to-pr.md` |
| User page | [`docs/commands/to-pr.md`](../../../commands/to-pr.md) |

## Role

Creates or updates one pull request (GitHub, Azure Repos) or merge request
(GitLab) from committed branch changes. Invocation alone authorizes only
preparation. Two exceptions publish without a question: `publication.autoApprove`
(§ 3) and **§ 5 Unattended publication**, reserved to a SAI coordinator that
holds a recorded publication answer.

## Interactive flow (§ 1–4)

**Prompts:** Always loaded: 26.5k; with every on-demand file: 26.5k.

```mermaid
flowchart TD
    subgraph SK["skills/universal/to-pr/SKILL.md (21.1k)"]
        C>"<b>§ 1. Resolve the destination</b><br/>collect → resolve → destination"]
        C -->|needs_input / ambiguous| CQ(["Ask provider, remote or target"]) --> C
        C --> P2>"<b>§ 2. Prepare the title and description</b><br/>description-format.md (5.3k), ratings block → query"]
        P2 --> P3>"<b>§ 3. Review and authorize</b><br/>push-query"]
        P3 --> AA{"auto_approve: true?"}
        AA -->|yes| P4
        AA -->|no| Q(["Approve PR message and push branch / Edit / Cancel"])
        Q -->|Edit| P2
        Q -->|Cancel| KEEP["Keep the draft, run nothing"]
        Q -->|Approve| P4
        P4["<b>§ 4. Push, publish once and verify</b><br/>push (push token) → prepare (receipt) → publish (publish token)"]
        P4 -->|"uncertain / partial_failure"| REC>"recover (read-only)<br/>→ resume only after a new approval"]
        P4 -->|ok| URL["Verified request URL"]
    end
```

## Unattended flow (§ 5)

**Prompts:** Always loaded: 29.8k; with every on-demand file: 29.8k.

```mermaid
flowchart TD
    subgraph PUBP["sai/commands/plan/publication.md (3.0k)"]
        PL1["<b>1. Destination</b>"] --> PL2>"<b>2. Plan inclusion</b><br/>plan-query → plan-commit --unattended"]
        PL2 --> PL3["<b>3. Request content</b><br/>publish_pr_as_draft: true, no closing fields"]
        PL3 --> PL4["<b>4. Push and publish</b>"]
    end
    subgraph PUBB["sai/commands/build/publication.md (5.6k)"]
        B1["<b>1. Destination</b>"] --> B2["<b>2. Request content</b><br/>closing_change / closing_line"]
        B2 --> B3["<b>3. Push and publish</b>"]
        B3 --> B4["<b>4. Request state</b><br/>draft or ready readback"]
    end
    PL4 & B3 --> U
    subgraph SK5["to-pr SKILL.md (21.1k) § 5. Unattended publication"]
        U>"push --unattended → prepare → publish --unattended<br/>no questions"]
        U --> RF{"refusal?"}
        RF -->|"force-push / default-branch / detached-head /<br/>not-published / request-merged / request-closed"| SKIP["Skip publication, report the cause"]
        RF -->|none| VER["Verified URL (recover once if uncertain)"]
    end
```

## Callers

| Caller | Mode | Through |
|---|---|---|
| User | `/to-pr`, § 1–4 | — |
| [`/sai-explore`](../commands/sai-explore.md), [`/sai-plan`](../commands/sai-plan.md), [`/sai-build`](../commands/sai-build.md) | `to-pr.js target` (tool only): the branch and remote their publication question names | `steps/route-selector.md` § Publication question, `plan/coordinator.md`, `build/coordinator.md` |
| [plan coordinator](../coordinators/sai-plan.md) | § 5, draft | `sai/commands/plan/publication.md` |
| [Direct Build coordinator](../coordinators/explore-direct-build.md) (explore slice) | § 5, draft or ready per slice | [build publication](../shared/build-publication.md) |
| [`/sai-build` coordinator](../coordinators/sai-build.md) | § 5, `yes` → ready, `draft` → draft | [build publication](../shared/build-publication.md) |

The publication answer itself is collected upstream: for `/sai-explore`, by
`steps/route-selector.md` § Publication question (Direct Build batch), or by the
`pr.publishAfterRun` setting.

## Load tree

Root: `skills/universal/to-pr/SKILL.md`, installed as `skills/to-pr/SKILL.md`. Always loaded: 21.1k; with every on-demand file: 21.1k.

Raw `fetch.js` output:

```text
skills/to-pr/SKILL.md  (21.1k)
```

```mermaid
flowchart LR
    N0["skills/to-pr/SKILL.md (21.1k)"]
```

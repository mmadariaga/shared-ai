# `to-pr` skill

| | |
|---|---|
| Kind | Skill, also a slash command (`/to-pr`) |
| Size | Always loaded: 17.6k; with every on-demand file: 41.0k. |
| Sources | `skills/universal/to-pr/SKILL.md`, `unattended.md`, `risk-overflow.md`, `providers/` |
| Tool | `sai/tools/to-pr.js` (`collect`, `resolve`, `destination`, `query`, `push-query`, `push`, `publish`, `recover`, `resume`, `plan-query`, `plan-commit`, `target`, `authorization-target`); the `<registry.json>` argument is optional: without it the tool reads its own installation's registry |
| Wrappers | `commands/{claude,opencode}/to-pr.md` |
| User page | [`docs/commands/to-pr.md`](../../../commands/to-pr.md) |

## Role

Creates or updates one pull request (GitHub, Azure Repos) or merge request
(GitLab) from committed branch changes. Invocation alone authorizes only
preparation. Two exceptions publish without a question: `publication.autoApprove`
(§ 3) and the **`unattended.md` overlay**, which only a SAI coordinator that
holds a recorded publication answer loads.

## Interactive flow (§ 1–4)

**Prompts:** Always loaded: 17.6k; with every on-demand file: 24.4k.

```mermaid
flowchart TD
    subgraph SK["skills/universal/to-pr/SKILL.md (17.6k)"]
        C>"<b>§ 1. Resolve the destination</b><br/>resolve (pending files announced) → destination"]
        C -->|needs_input / ambiguous| CQ(["Ask provider, remote or target"]) --> C
        C --> P2>"<b>§ 2. Prepare the title and description</b><br/>collect, committed diff read whole or by path, description format inline, ratings block → query"]
        P2 -.->|"stored ratings stale or absent"| RISK["sai/policies/inherent-risk.md (5.2k)"]
        P2 -.->|"description over the provider limit"| OVF["risk-overflow.md (1.6k)"]
        P2 --> P3>"<b>§ 3. Review and authorize</b><br/>push-query"]
        P3 --> AA{"auto_approve: true?"}
        AA -->|yes| P4
        AA -->|no| Q(["Approve PR message and push branch / Edit / Cancel"])
        Q -->|Edit| P2
        Q -->|Cancel| KEEP["Keep the draft, run nothing"]
        Q -->|Approve| P4
        P4["<b>§ 4. Push, publish once and verify</b><br/>push (push token) → publish (publish token, harness → new receipt)"]
        P4 -->|"uncertain / partial_failure"| REC>"recover (read-only)<br/>→ resume only after a new approval"]
        P4 -->|ok| URL["Verified request URL"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class RISK,OVF lazy
```

## Unattended flow (`unattended.md`)

**Prompts:** Always loaded: 8.3k; with every on-demand file: 9.5k.

```mermaid
flowchart TD
    subgraph PUBP["sai/commands/plan/publication.md (3.0k)"]
        PL1["<b>1. Destination</b>"] --> PL2>"<b>2. Plan inclusion</b><br/>plan-query → plan-commit --unattended"]
        PL2 --> PL3["<b>3. Request content</b><br/>publish_pr_as_draft: true, no closing fields"]
        PL3 --> PL4["<b>4. Push and publish</b>"]
    end
    subgraph PUBB["sai/commands/build/publication.md (5.3k)"]
        B1["<b>1. Destination</b>"] --> B2["<b>2. Request content</b><br/>publish_pr_as_draft, closing_change / closing_line"]
        B2 --> B3["<b>3. Push and publish</b>"]
        B3 --> B4["<b>4. Request state</b><br/>draft or ready readback"]
    end
    PL4 & B3 --> U
    subgraph SK5["skills/universal/to-pr/unattended.md (1.3k)"]
        U>"Runs to-pr § 1. Resolve the destination and § 2. Prepare the title and description, then push-query<br/>push --unattended → publish --unattended, no questions"]
        U --> RF{"refusal?"}
        RF -->|"refusal values: to-pr.js push / publish --help"| SKIP["Skip publication, report the cause"]
        RF -->|none| VER["Verified URL (recover read-only if uncertain)"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style SK5 stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

- Why the callers own the draft value, the closing fields and the request state:
  each card is loaded before the overlay and states its own publication
  contract; the overlay keeps only the mechanics both callers share.

## Callers

| Caller | Mode | Through |
|---|---|---|
| User | `/to-pr`, § 1–4 | — |
| [`/sai-explore`](../commands/sai-explore.md), [`/sai-plan`](../commands/sai-plan.md), [`/sai-build`](../commands/sai-build.md) | `to-pr.js target` (tool only): the branch and remote their publication question names; Explore passes its quoted preview as `--pending-branch`, or the current branch for `No`/`none` | `steps/route-selector.md` § Publication question, `plan/coordinator.md`, `build/coordinator.md` |
| [plan coordinator](../coordinators/sai-plan.md) | `unattended.md`, draft | `sai/commands/plan/publication.md` |
| [Direct Build coordinator](../coordinators/direct-build-run.md) (explore slice) | `unattended.md`, draft or ready per slice | [build publication](../shared/build-publication.md) |
| [`/sai-build` coordinator](../coordinators/sai-build.md) | `unattended.md`, `yes` → ready, `draft` → draft | [build publication](../shared/build-publication.md) |

The publication answer itself is collected upstream: for `/sai-explore`, by
`steps/route-selector.md` § Publication question (Direct Build batch, before
backlog publication), or by the `pr.publishAfterRun` setting.

## Load tree

Root: `skills/universal/to-pr/SKILL.md`, installed as `skills/to-pr/SKILL.md`. Always loaded: 17.6k; with every on-demand file: 41.0k.

Raw `fetch.js` output:

```text
skills/to-pr/SKILL.md  (17.6k)
  ? skills/to-pr/unattended.md  (1.3k)
  ? sai/policies/inherent-risk.md  (5.2k)
    ? sai/policies/tool-resolution.md  (7.8k)
      ? sai/policies/tool-call-notes.md  (2.7k)
      ? sai/policies/tool-source.md  (1.6k)
    ? sai/policies/tool-results.md  (3.2k)
  ? skills/to-pr/risk-overflow.md  (1.6k)
```

```mermaid
flowchart LR
    N0["skills/to-pr/SKILL.md (17.6k)"]
    subgraph ONDEMAND["On demand (Fetch?)"]
        N1["skills/to-pr/unattended.md (1.3k)<br/>unattended publication overlay"]
        N2["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N3["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N5["policies/tool-source.md (1.6k)"]
        N6["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N7["skills/to-pr/risk-overflow.md (1.6k)<br/>ratings block overflow"]
    end
    N0 -.->|"a SAI coordinator holds a recorded publication answer"| N1
    N0 -.->|"stored ratings stale or absent"| N2
    N2 --> N3
    N3 --> N4
    N3 --> N5
    N2 -.->|"before reading a tool result"| N6
    N0 -.->|"description over the provider limit"| N7
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N1,N2,N3,N4,N5,N6,N7 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

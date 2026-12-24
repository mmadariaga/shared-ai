# Build publication

| | |
|---|---|
| Kind | Shared satellite flow (no command, coordinator, worker, or skill of its own) |
| Size | Always loaded: 5.3k; with every on-demand file: 5.3k. |
| Source | `sai/commands/build/publication.md` |
| Runs | in the caller's session, unattended: it asks nothing and never stops the run |
| Skill | [to-pr](../skills/to-pr.md) with its `unattended.md` overlay, through `sai/tools/to-pr.js` |
| Callers | [`/sai-build` coordinator](../coordinators/sai-build.md) § Close › ¶ Publication; [Direct Build coordinator](../coordinators/direct-build-run.md) § Close › ¶ Publication |

## Role

Publishes a completed build: the non-force push of the current branch and the
creation or update of one PR/MR. The caller's held publication answer is the
confirmation, so nothing is asked. Every failure is a skipped or incomplete
publication reported in one paragraph; the build stays completed.

## Inputs per caller

| Caller | Held answer | `publish_pr_as_draft` | `closing_line` | Pending findings |
|---|---|---|---|---|
| `/sai-build` | `yes` / `draft` ([publication answer](publication-answer.md)); destination must match its held authorization | `false` for `yes`, `true` for `draft` | none: taken from the change's `backlog_origin` | disagreements the stages left open, plus segment 1's pending findings from `pending-findings.md` in the build directory |
| `/sai-direct-build` | held `yes` ([publication answer](publication-answer.md)); destination must match its held authorization | `false`: always ready for review | the archive plan's line, when it has one | none |

## Flow

**Prompts:** Always loaded: 6.6k; with every on-demand file: 6.6k.

```mermaid
flowchart TD
    IN["Caller: change name, publish_pr_as_draft,<br/>closing_line (optional), pending findings"] --> L
    subgraph PUB["build/publication.md (5.3k)"]
        L["🔗 Load the to-pr skill<br/>with its unattended.md (1.3k) overlay"]
        L --> D1>"1. Destination<br/>resolve → destination"]
        D1 -->|"unresolved provider, ambiguous remote,<br/>detached HEAD, no access"| SKIP["Skip, name the missing fact"]
        D1 --> D2>"2. Request content<br/>title, description (+ ## Pending findings),<br/>ratings, query with closing_change / closing_line, push-query"]
        D2 -->|"multiple matching requests"| SKIP
        D2 --> D3>"🔗 3. Push and publish, sequenced by to-pr<br/>push --unattended → publish --unattended (harness)"]
        D3 -->|"refusal: default-branch, detached-head,<br/>not-published, request-merged, request-closed"| SKIP
        D3 -->|"push uncertain or failed"| SKIP
        D3 -->|"publish uncertain / partial_failure"| REC>"🔗 recover once with the receipt (read-only), per to-pr"]
        D3 --> D4{"4. Request state<br/>publish_pr_as_draft readback"}
        REC --> D4
        D4 -->|"ready failed"| DRAFT["Request stays a draft, reason reported"]
        D4 --> OK["Verified URL + state"]
    end
    SKIP & DRAFT & OK --> RP["🔗 One-paragraph report: push, URL and state,<br/>warnings; how to continue with /to-pr"]
```

> **Links:** [to-pr](../skills/to-pr.md) ·
> [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [Direct Build coordinator](../coordinators/direct-build-run.md)

## Load tree

Root: `sai/commands/build/publication.md`, installed as `sai/commands/build/publication.md`. Always loaded: 5.3k; with every on-demand file: 5.3k.

Raw `fetch.js` output:

```text
sai/commands/build/publication.md  (5.3k)
```

```mermaid
flowchart LR
    N0["commands/build/publication.md (5.3k)<br/>PR publication"]
```

## Links

| Node | Page |
|---|---|
| to-pr skill | [skills/to-pr.md](../skills/to-pr.md) |
| `/sai-build` coordinator | [coordinators/sai-build.md](../coordinators/sai-build.md) |
| Publication answer | [shared/publication-answer.md](publication-answer.md) |
| Direct Build coordinator | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |

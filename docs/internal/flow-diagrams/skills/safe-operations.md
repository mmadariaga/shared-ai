# `safe-operations` skill

| | |
|---|---|
| Kind | Skill (guardrail, no flow of its own) |
| Size | Always loaded: 2.0k; with every on-demand file: 2.0k. |
| Source | `skills/universal/safe-operations/SKILL.md` |

## Role

**Prompts:** Always loaded: 2.0k; with every on-demand file: 2.0k.

Weighs reversibility and impact of every action. Local, reversible actions go
ahead; destructive, hard-to-reverse, or shared-system actions wait for a
confirmation. A confirmation the running command already holds for that exact
operation counts: an authorization gate the user answered, or a selection the
command defines as pre-authorizing it (a Direct Build route choice, a recorded
publication answer).

```mermaid
flowchart TD
    A["Action<br/>skills/universal/safe-operations/SKILL.md (2.0k)"] --> K{"Kind"}
    K -->|"local, reversible"| GO["Go ahead"]
    K -->|"destructive / hard to reverse /<br/>visible to others"| H{"Confirmation held<br/>for this exact operation?"}
    H -->|yes| GO
    H -->|no| ASK(["Ask the user"])
```

## Callers

[`/sai-explore`](../commands/sai-explore.md) § Behaviors, the
[Direct Build coordinator](../coordinators/explore-direct-build.md), the plan
[segments](../coordinators/plan-spec-segment.md),
[`sai-archive-worker`](../workers/sai-archive-worker.md), the
[implement segment](../coordinators/implement-segment.md), the
[`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md), the
[review segment](../coordinators/review-segment.md), the
[audit cycle](../coordinators/audit-cycle.md), [`/sai-backfill`](../commands/sai-backfill.md),
[`/sai-archive`](../commands/sai-archive.md),
[`/sai-merge`](../commands/sai-merge.md),
[`/sai-commit`](../commands/sai-commit.md),
[`/sai-worktree`](../commands/sai-worktree.md),
[`/sai-retire-docs`](../commands/sai-retire-docs.md),
the [backlog implementation start](../shared/backlog-implementation-start.md) flow,
[to-backlog](to-backlog.md), [to-pr](to-pr.md),
[new-change-branch](new-change-branch.md).

## Load tree

Root: `skills/universal/safe-operations/SKILL.md`, installed as `skills/safe-operations/SKILL.md`. Always loaded: 2.0k; with every on-demand file: 2.0k.

Raw `fetch.js` output:

```text
skills/safe-operations/SKILL.md  (2.0k)
```

```mermaid
flowchart LR
    N0["skills/safe-operations/SKILL.md (2.0k)"]
```

## Links

| Node | Page |
|---|---|
| Callers | see § Callers |

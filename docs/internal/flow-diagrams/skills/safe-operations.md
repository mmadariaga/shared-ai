# `safe-operations` skill

| | |
|---|---|
| Kind | Skill (guardrail, no flow of its own) |
| Size | Always loaded: 1.9k; with every on-demand file: 1.9k. |
| Source | `skills/universal/safe-operations/SKILL.md` |
| Granted by | the profiles of the always-loading commands; `boot`'s `skills: ["*"]` covers `/sai-worktree`, `/sai-retire-docs`, and `/sai-explore` |

## Role

**Prompts:** Always loaded: 1.9k; with every on-demand file: 1.9k.

Weighs reversibility and impact of every action. Local, reversible actions go
ahead; destructive, hard-to-reverse, or shared-system actions wait for a
confirmation. A confirmation the running command already holds for that exact
operation counts: an authorization gate the user answered, or a selection the
command defines as pre-authorizing it (a Direct Build route choice, a recorded
publication answer).

```mermaid
flowchart TD
    A["Action<br/>skills/universal/safe-operations/SKILL.md (1.9k)"] --> K{"Kind"}
    K -->|"local, reversible"| GO["Go ahead"]
    K -->|"destructive / hard to reverse /<br/>visible to others"| H{"Confirmation held<br/>for this exact operation?"}
    H -->|yes| GO
    H -->|no| ASK(["Ask the user"])
```

## Callers

Grouped by loader file. **Always** loads it with `Fetch` when the card loads; **on demand** loads it with `Fetch?`, only on the named branch.

| Loader file | Load | Page |
|---|---|---|
| `sai/commands/commit/coordinator.md` | always | [`/sai-commit`](../commands/sai-commit.md) |
| `sai/commands/merge/coordinator.md` | always | [`/sai-merge`](../commands/sai-merge.md) |
| `sai/commands/archive/coordinator.md` | always | [`/sai-archive`](../commands/sai-archive.md) |
| `sai/commands/spec/coordinator.md`, `sai/commands/design/coordinator.md` | always (one load per plan session) | plan [segments](../coordinators/plan-spec-segment.md) |
| `sai/commands/implement/coordinator.md` | always | [implement segment](../coordinators/implement-segment.md) |
| `sai/commands/deep-review/coordinator.md` | always (covers its review and audit segments) | [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) |
| `sai/commands/worktree/body.md` | always | [`/sai-worktree`](../commands/sai-worktree.md) |
| `sai/commands/retire-docs/body.md` | always | [`/sai-retire-docs`](../commands/sai-retire-docs.md) |
| `sai/commands/explore/direct-build-coordinator.md` | always | [Direct Build coordinator](../coordinators/explore-direct-build.md) |
| `sai/commands/archive/steps/direct-build-execute.md` | always (Direct Build execute order) | [`sai-archive-worker`](../workers/sai-archive-worker.md) |
| `sai/policies/implement-ownership.md` | on demand: `Discard and start` | [Implement ownership](../shared/implement-ownership.md) |
| `sai/commands/explore/steps/backlog-assignment.md` | on demand: first non-`verify_only` `apply-assignment` | [Direct Build coordinator](../coordinators/explore-direct-build.md) |
| `sai/commands/plan/issue-import.md` | on demand: approved assignment write | [`/sai-plan` coordinator](../coordinators/sai-plan.md) |
| `to-backlog`, `to-pr`, `new-change-branch` skills | by prose ("Load `safe-operations`") | [to-backlog](to-backlog.md), [to-pr](to-pr.md), [new-change-branch](new-change-branch.md) |

## Load tree

Root: `skills/universal/safe-operations/SKILL.md`, installed as `skills/safe-operations/SKILL.md`. Always loaded: 1.9k; with every on-demand file: 1.9k.

Raw `fetch.js` output:

```text
skills/safe-operations/SKILL.md  (1.9k)
```

```mermaid
flowchart LR
    N0["skills/safe-operations/SKILL.md (1.9k)"]
```

## Links

| Node | Page |
|---|---|
| Callers | see § Callers |

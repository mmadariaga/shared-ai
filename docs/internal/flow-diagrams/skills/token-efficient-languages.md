# `token-efficient-languages` skill

| | |
|---|---|
| Kind | Skill (contract, no flow) |
| Size | Always loaded: 0.9k; with every on-demand file: 0.9k. |
| Source | `skills/universal/token-efficient-languages/SKILL.md` |
| Loaded by | `sai/policies/remember.md` (so every card that fetches it), `sai/commands/implement/worker-common.md`, [`budget-ro`](budget.md) |

## Role

**Prompts:** Always loaded: 3.6k; with every on-demand file: 3.6k.

Three rules: reason in English, reply in the user's language, write artifacts
in English. The project setting `explore.chatPublicLanguage` and
`sai/policies/chat-language.md` refine the reply language.

```mermaid
flowchart LR
    RM["policies/remember.md (2.8k)"] --> TL["skills/universal/token-efficient-languages/SKILL.md (0.9k)"]
    BRO["🔗 budget-ro"] --> TL
    TL --> R1["1. Reason in English"]
    TL --> R2["2. Respond in user's language"]
    TL --> R3["3. Artifacts in English"]
```

> **Links:** [budget-ro](budget.md)

## Callers

Every card that fetches `remember.md`: [`/sai-explore`](../commands/sai-explore.md),
the [Direct Build coordinator](../coordinators/explore-direct-build.md),
[`/sai-plan`](../coordinators/sai-plan.md) and its plan
[segments](../coordinators/plan-spec-segment.md), [`/sai-build`](../coordinators/sai-build.md), the
[implement segment](../coordinators/implement-segment.md), the `/sai-deep-review`
[coordinator](../coordinators/sai-deep-review.md),
[`/sai-archive`](../commands/sai-archive.md), [`/sai-backfill`](../commands/sai-backfill.md),
[`/sai-commit`](../commands/sai-commit.md), [`/sai-merge`](../commands/sai-merge.md),
[`/sai-worktree`](../commands/sai-worktree.md), [`/sai-retire-docs`](../commands/sai-retire-docs.md),
[`/sai-retrospective`](../commands/sai-retrospective.md), [`/sai-status`](../commands/sai-status.md),
and the spec, review, security, performance, accessibility, and backfill workers.
Through `worker-common.md`: the plan RED, fix RED, GREEN, and Direct Build implementer
workers. Through [`budget-ro`](budget.md): the cards that load it.

## Load tree

Root: `skills/universal/token-efficient-languages/SKILL.md`, installed as `skills/token-efficient-languages/SKILL.md`. Always loaded: 0.9k; with every on-demand file: 0.9k.

Raw `fetch.js` output:

```text
skills/token-efficient-languages/SKILL.md  (0.9k)
```

```mermaid
flowchart LR
    N0["skills/token-efficient-languages/SKILL.md (0.9k)"]
```

## Links

| Node | Page |
|---|---|
| `budget-ro` | [skills/budget.md](budget.md) |

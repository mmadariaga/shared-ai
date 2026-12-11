# `token-efficient-languages` skill

| | |
|---|---|
| Kind | Skill (contract, no flow) |
| Size | Always loaded: 0.9k; with every on-demand file: 0.9k. |
| Source | `skills/universal/token-efficient-languages/SKILL.md` |
| Loaded by | `sai/policies/remember.md` (so every card that fetches it), [`budget-ro`](budget.md) |

## Role

**Prompts:** Always loaded: 2.8k; with every on-demand file: 2.8k.

Three rules: reason in English, reply in the user's language, write artifacts
in English. The project setting `explore.chatPublicLanguage` and
`sai/policies/public-chat.md` § Chat language refine the reply language.

```mermaid
flowchart LR
    RM["policies/remember.md (2.8k)"] --> TL["token-efficient-languages"]
    BRO["🔗 budget-ro"] --> TL
    TL --> R1["1. Reason in English"]
    TL --> R2["2. Respond in user's language"]
    TL --> R3["3. Artifacts in English"]
```

> **Links:** [budget-ro](budget.md)

## Callers

Every card that fetches `remember.md`: [`/sai-explore`](../commands/sai-explore.md),
the [Direct Build coordinator](../coordinators/explore-direct-build.md), the plan
[segments](../coordinators/plan-spec-segment.md), the
[implement segment](../coordinators/implement-segment.md), the `/sai-deep-review`
[coordinator](../coordinators/sai-deep-review.md) and its review and audit
segments, and the plan, build, review, audit, and backfill workers.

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

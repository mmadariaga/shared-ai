# `sai-adversarial-expert-review-worker`

| | |
|---|---|
| Kind | Routed worker (subagent) |
| Size | Always loaded: 9.3k; with every on-demand file: 9.3k. |
| Card | `sai/commands/adversarial-expert-review/worker.md` (its whole standing contract) |
| Brief | `sai/commands/adversarial-expert-review/brief.md` (what the coordinator sends) |
| Policy (coordinator side) | `sai/policies/adversarial-expert-review.md` |
| Binding | `sai/orchestration/workers/bindings/adversarial-expert-review-worker.md` |

## Role

Independent reviewer of one product at one checkpoint. It finds defects and
corrects those it may; the coordinator keeps or reverts each correction. The
card loads no SAI policy: the brief carries the product, the scope, and the
procedure.

## Flow

**Prompts:** Always loaded: 15.6k; with every on-demand file: 15.6k.

```mermaid
flowchart TD
    R["§ Ready handshake<br/>event: ready, no warming"] --> TM
    subgraph W["worker.md (9.3k) › § Task message"]
        TM["--report-dir + brief:<br/>Mode · Product · Approved scope · Allowed write paths ·<br/>Transfer path · … · Procedure"]
        TM --> MISS{"Field missing?"}
        MISS -->|yes| NI["needs_input naming the field"]
        MISS -->|no| MODE{"Mode"}
    end
    subgraph B["brief.md (6.3k)"]
        MODE -->|document| DOC["§ Procedure for document mode<br/>verify hashes → corrected copies →<br/>change-document.js check --slice"]
        MODE -->|mutations| MUT["§ Procedure for mutations mode<br/>edit product files in place, within allowed paths"]
        MODE -->|assessment| ASM["§ Procedure for assessment mode<br/>mark '(EXCLUDED: reason)' on report headings"]
    end
    DOC & MUT & ASM --> FND
    subgraph W2["worker.md (9.3k)"]
        FND["§ Findings<br/>H/M/L + ¶ Scope observations (no severity)"]
        FND --> REP["§ Report<br/>findings, corrected_documents"]
    end
    REP -.->|"feedback round"| TM
```

## Checkpoints that use it

| Checkpoint | Mode | Who relays the feedback |
|---|---|---|
| [`/sai-explore`](../commands/sai-explore.md) § Expert review checkpoint | document | the user or `auto` decides; amendments re-registered |
| [`/sai-plan` coordinator](../coordinators/sai-plan.md) § Plan stage | mutations | [`sai-2-design-worker`](sai-2-design-worker.md) answers accept / reject |
| [Direct Build coordinator](../coordinators/explore-direct-build.md) Step 6c | mutations | [`sai-direct-build-worker`](sai-direct-build-worker.md) answers accept / reject |
| [`/sai-build` coordinator](../coordinators/sai-build.md) § Expert stage, § Review stage, final verification | mutations | [`sai-3-green-worker`](sai-3-green-worker.md) answers accept / reject; the expert answers [`sai-4-review-worker`](sai-4-review-worker.md) patches accept / retire |
| [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) § Assessment pass, § Expert stage | assessment (EXCLUDED marks on report headings), then mutations | the coordinator checks the marks; [`sai-3-green-worker`](sai-3-green-worker.md) answers the expert stage |

> **Links:** see the table above.

## Load tree

Root: `sai/commands/adversarial-expert-review/worker.md`, installed as `sai/commands/adversarial-expert-review/worker.md`. Always loaded: 9.3k; with every on-demand file: 9.3k.

Raw `fetch.js` output:

```text
sai/commands/adversarial-expert-review/worker.md  (9.3k)
```

```mermaid
flowchart LR
    N0["commands/adversarial-expert-review/worker.md (9.3k)"]
```

## Links

| Node | Page |
|---|---|
| `/sai-explore` | [commands/sai-explore.md](../commands/sai-explore.md) |
| `/sai-plan` coordinator | [coordinators/sai-plan.md](../coordinators/sai-plan.md) |
| Direct Build coordinator | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| `sai-2-design-worker`, `sai-direct-build-worker` | [sai-2-design-worker](sai-2-design-worker.md) · [sai-direct-build-worker](sai-direct-build-worker.md) |

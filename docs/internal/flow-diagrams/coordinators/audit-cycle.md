# Audit cycle coordinator

| | |
|---|---|
| Kind | Coordinator card (segment, one cycle per audit), loaded on demand by the `/sai-deep-review` main session |
| Size | Always loaded: 4.6k; with every on-demand file: 4.6k. |
| Card | `sai/commands/audit/coordinator.md` |
| Invoked by | [`/sai-deep-review` coordinator](sai-deep-review.md) § Audits, with `Fetch?` when its triage activates at least one audit |
| Workers | [`sai-5-security-worker`](../workers/sai-5-security-worker.md), [`sai-6-performance-worker`](../workers/sai-6-performance-worker.md), [`sai-7-accessibility-worker`](../workers/sai-7-accessibility-worker.md), one per cycle |
| State machine | `{audit}-steps@1` (session key `{audit}-{name}`), one per cycle |

## Role

The audit segment of `/sai-deep-review`, its only caller: one cycle per
activated audit, each in a fresh worker, ending in a verified and committed
`openspec/changes/{name}/{audit}.md`, or its Not Applicable form. Each cycle
holds no state outside its own `sai-state` session, so the cycles run in
parallel and only the `sai-state` calls and the commits are serialized. It fixes
nothing and prints no report of its own.

## 1. Parallel cycles

**Prompts:** Always loaded: 8.2k; with every on-demand file: 8.2k.

```mermaid
flowchart TD
    subgraph PC["coordinator.md (4.6k) › § Parallel cycles"]
        S5[("{audit}-{name} · {audit}-steps@1 per cycle<br/>per stage-machine-steps.md (3.6k)")]
        S5 --> W1["Create every activated worker through its binding, one same-turn batch<br/>(security / performance / accessibility-worker.md)<br/>creation message: Active step: … · change, options, report path"]
        W1 --> W3>"receive --command {audit} → progress emit {audit}-steps@1<br/>(several ids = skipped stages) · fixed order"]
        W3 -->|"next.follow"| W2["Continue: Active step: next pointer"]
        W2 --> W3
        W2 -->|needs_input| NI{"¶ Questions<br/>artifacts answer it?"}
        NI -->|yes| ASM["Answer + keep as an assumption"] --> W2
        NI -->|"no, changes the report"| ESC(["Ask through the native picker (only that cycle waits)<br/>--unattended: best reading"])
        W3 --> W4["Terminal report"]
    end
    W4 --> CL[["🔗 § Close (section 2)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class W1,W2,ASM subagent
```

> **Links:** [sai-5-security-worker](../workers/sai-5-security-worker.md) ·
> [sai-6-performance-worker](../workers/sai-6-performance-worker.md) ·
> [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) ·
> [section 2](#2-close-and-obstacles)

## 2. Close and obstacles

**Prompts:** Always loaded: 8.7k; with every on-demand file: 8.7k.

```mermaid
flowchart TD
    subgraph CL["coordinator.md (4.6k) › § Close"]
        R{"Report"}
        R -->|failed| FL["Dispose · record failed · nothing committed"]
        R -->|completed| D["Dispose the worker (last use)"]
        D --> V>"¶ Verify<br/>lint.js audit-report · check-cited-paths.js · counts = tally"]
        V --> CM>"¶ Commit<br/>plan-git.js checkpoint: temporary commit of {audit}"]
    end
    V -->|fails| OB
    subgraph OBS["coordinator.md (4.6k) › § Obstacles"]
        OB["🔗 review/coordinator.md (4.1k) § Obstacles, per audit<br/>(the disposed worker gets no message)"]
        OB --> FAIL["3 attempts spent → audit recorded failed, others finish"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class OB subagent
```

> **Links:** [`/sai-deep-review` coordinator](sai-deep-review.md) ·
> [review segment](review-segment.md)

## Load tree

Root: `sai/commands/audit/coordinator.md`, installed as `sai/commands/audit/coordinator.md`. Always loaded: 4.6k; with every on-demand file: 4.6k.

Raw `fetch.js` output:

```text
sai/commands/audit/coordinator.md  (4.6k)
```

```mermaid
flowchart LR
    N0["commands/audit/coordinator.md (4.6k)<br/>audit cycle"]
```

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` coordinator (caller) | [coordinators/sai-deep-review.md](sai-deep-review.md) |
| Audit workers | [sai-5-security-worker](../workers/sai-5-security-worker.md) · [sai-6-performance-worker](../workers/sai-6-performance-worker.md) · [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) |

# Audit cycle coordinator

| | |
|---|---|
| Kind | Coordinator card (one cycle per audit), read by section by the `/sai-deep-review` main session |
| Size | Always loaded: 56.1k; with every on-demand file: 91.3k. |
| Card | `sai/commands/audit/coordinator.md` (+ `sai/commands/{audit}/options.md`) |
| Invoked by | [`/sai-deep-review` coordinator](sai-deep-review.md) § Audits, which reads its Start steps 5–6, § The worker, § Close, and § Obstacles in path mode and replaces Start steps 1–4 |
| Workers | [`sai-5-security-worker`](../workers/sai-5-security-worker.md), [`sai-6-performance-worker`](../workers/sai-6-performance-worker.md), [`sai-7-accessibility-worker`](../workers/sai-7-accessibility-worker.md), one per cycle |
| State machine | `{audit}-steps@1` (session key `{audit}-{name}`), one per cycle |

## Role

One audit of a change in a fresh worker, ending in a verified and committed
`openspec/changes/{name}/{audit}.md`, or its Not Applicable form. The cycle
holds no state outside its own `sai-state` session, so `/sai-deep-review` drives
several cycles in parallel and serializes only the `sai-state` calls and the
commits. It fixes nothing.

## 1. Start and dispatch

**Prompts:** Always loaded: 13.3k; with every on-demand file: 13.3k.

```mermaid
flowchart TD
    subgraph ST["coordinator.md (13.3k) › § Start"]
        S14["1–4. Options, change, proposal.md, dev-server URL<br/>(done by the deep-review coordinator in its place)"]
        S14 --> S5[("5. spawn {audit}-{name} · reset {audit}-steps@1")]
        S5 --> S6>"6. subagent-reports.js open: report dir + scratch folder"]
    end
    S6 --> W1
    subgraph WK["coordinator.md (13.3k) › § The worker"]
        W1["Create the {audit} worker through its binding's § Coordinator cycle<br/>(security / performance / accessibility-worker.md)<br/>creation message: --report-dir · Active step: … ·<br/>change, options as given, report path, scratch folder"]
        W1 --> W3
        W1 -.-> UD["¶ Writable paths of the watch<br/>{report} + scratch folder; one watch until the dispose"]
        W2["Continue: Active step: next pointer"] --> W3>"receive: progress-… → emit --progress {audit}-steps@1<br/>(several ids = skipped stages)"]
        W3 -->|"next.follow"| W2
        W2 -->|needs_input| NI{"Artifacts answer it?"}
        NI -->|yes| ASM["Answer + keep as an assumption"] --> W2
        NI -->|"no, changes the report"| ESC(["Escalate through the native picker"])
        W3 --> W4["Terminal report (--command {audit})"]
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

**Prompts:** Always loaded: 13.3k; with every on-demand file: 13.3k.

```mermaid
flowchart TD
    subgraph CL["coordinator.md (13.3k) › § Close"]
        R{"Report"}
        R -->|failed| FL["Dispose · print summary · nothing committed"]
        R -->|completed| D["Dispose the worker (last use)"]
        D --> V>"¶ Verify<br/>lint.js audit-report · check-cited-paths.js · counts = tally"]
        V --> CM["¶ Commit<br/>git check-ignore → commit {audit}.md alone"]
        CM --> RP["¶ Report<br/>summary · assumptions · {Audit} audit done."]
    end
    V -->|fails| OB
    subgraph OBS["coordinator.md (13.3k) › § Obstacles"]
        OB["audit-report: new worker or mechanical repair<br/>(the disposed worker gets no message)"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class OB subagent
```

Inside `/sai-deep-review`: the commit subject is `chore(deep-review): temporary
commit of {audit}`, followed by `build_head`; an exhausted budget records the
audit as `failed` instead of escalating, and the other audits finish.

> **Links:** [`/sai-deep-review` coordinator](sai-deep-review.md)

## Load tree

Root: `sai/commands/audit/coordinator.md`, installed as `sai/commands/audit/coordinator.md`. Always loaded: 56.1k; with every on-demand file: 91.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 13 nodes, 4 conditional, 2 skills, 0 unresolved, 91.3k chars
sai/commands/audit/coordinator.md  (13.3k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  sai/policies/tool-resolution.md  (7.8k)
    sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/finding-state.md  (3.5k)
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
  sai/policies/worker-report-transport.md  (12.0k)
    ? sai/policies/worker-report-author.md  (3.2k)
    ? sai/policies/worker-report-receiver.md  (20.2k)
    ? sai/policies/worker-report-budget.md  (5.4k)
  ? sai/policies/obstacle-escalation.md  (6.4k)
```

```mermaid
flowchart LR
    N0["commands/audit/coordinator.md (13.3k)<br/>audit cycle"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N6["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N7["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N8["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N9["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N10["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N11["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N12["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N13["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N14["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N0 --> N7
    N0 --> N8
    N8 --> N9
    N0 --> N10
    N10 -.->|"saving a report as a routed worker"| N11
    N10 -.->|"subagent operation or report receipt"| N12
    N10 -.->|"dispatching a budget agent"| N13
    N0 -.->|"an obstacle occurs"| N14
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N11,N12,N13,N14 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md)

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` coordinator (caller) | [coordinators/sai-deep-review.md](sai-deep-review.md) |
| Audit workers | [sai-5-security-worker](../workers/sai-5-security-worker.md) · [sai-6-performance-worker](../workers/sai-6-performance-worker.md) · [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) |

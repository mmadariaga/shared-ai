# `/sai-deep-review`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 282.7k; with every on-demand file: 366.6k. |
| Wrappers | `commands/claude/sai-deep-review.md`, `commands/opencode/sai-deep-review.md` |
| Card | `sai/commands/deep-review/coordinator.md` → [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) |
| Segments | [review segment](../coordinators/review-segment.md) → [audit cycles](../coordinators/audit-cycle.md) (parallel) → Assessment → [implement segment](../coordinators/implement-segment.md) (fix) → expert stage ([`/sai-build` coordinator](../coordinators/sai-build.md) § 3) |
| State machines | `implement-run@1` (key `implement-{name}`, `build_owner` `deep-review`), `review-steps@1`, `{audit}-steps@1` per audit, `red-steps@1`, `green-steps@1` |
| User page | [`docs/commands/sai-deep-review.md`](../../../commands/sai-deep-review.md) |

## Role

Reviews a change, runs the audits the user selected and the review flags,
lets an adversarial expert decide which findings get fixed, fixes them through
the implement segment, has the expert review that build, and squashes every
commit of the run into one local commit. It asks only at Start (one round), and
`--unattended` asks nothing from Start to Close.

## 1. Invocation and Start

**Prompts:** Always loaded: 283.7k; with every on-demand file: 367.6k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-deep-review.md (1.0k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name deep-review, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["deep-review/coordinator.md (38.0k) › § Start"]
        S1["1. Options = union of review, security, performance,<br/>accessibility options.md (1.0k) + --expert-review, --unattended"]
        S1 -->|"unknown, --full + --parent-branch,<br/>--unattended + --expert-review ask"| BAD["Cannot start /sai-deep-review: … (end)"]
        S1 --> S2["🔗 2. Resolve the change name (as the review segment does)"]
        S2 --> S3[["🔗 3. Start round (section 2)"]]
        S3 --> S4[("4. Squash base<br/>build_base, build_dir, build_owner deep-review")]
        S4 -->|"recorded base"| RE[["🔗 § Re-entry (sai-deep-review coordinator § 5)"]]
        S4 --> S5[["🔗 5. Review segment<br/>review/coordinator.md (13.5k) with {options-for-review}"]]
    end
```

> **Links:** [fetch](../skills/fetch.md) ·
> [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) ·
> [review segment](../coordinators/review-segment.md) ·
> [section 2](#2-start-round)

## 2. Start round

**Prompts:** Always loaded: 281.7k; with every on-demand file: 365.6k.

```mermaid
flowchart TD
    subgraph SR["deep-review/coordinator.md (38.0k) › § Start › 3. Start round"]
        R[("status of implement-run@1")]
        R --> OWN{"build_owner = build?"}
        OWN -->|yes| DQ(["Discard and start / Stop<br/>(--unattended: stop)"])
        DQ -->|discard| RET["restore swaps · close stopped · build_reset ·<br/>remove its build directory"]
        OWN -->|no| ER
        RET --> ER{"Expert review answer<br/>--expert-review → recorded → expertReview.deepReview"}
        ER --> UN{"--unattended?"}
        UN -->|no| Q(["¶ Without --unattended: one round<br/>expert question (if unresolved): No / decide / ask me ·<br/>audit multi-select: Security, Performance, Accessibility"])
        UN -->|yes| DEF["¶ With --unattended<br/>no answer → auto · ask applied as auto ·<br/>every audit the triage activates"]
        Q -->|"no audit selected"| EMPTY["¶ Empty selection<br/>Nothing to review … (end)"]
        Q --> REC[("record kind=expert_review")]
        DEF --> REC
    end
```

A rerun that reuses `review.md` marks each audit whose triage value is `Yes` as
`(Recommended)` in the multi-select.

> **Links:** none beyond this page.

## 3. Run and close

**Prompts:** Always loaded: 349.9k; with every on-demand file: 431.2k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-deep-review<br/>deep-review/coordinator.md (38.0k)
    box rgba(37,99,235,0.12) Subagents
        participant RV as sai-4-review-worker<br/>review/worker.md (5.9k)
        participant AU as sai-5/6/7 audit workers<br/>security/worker.md (1.4k)<br/>performance/worker.md (1.5k)<br/>accessibility/worker.md (2.1k)
        participant X as expert reviewer<br/>adversarial-expert-review/worker.md (9.3k)
        participant G as sai-3-green-worker (+ sai-3-red-worker)<br/>implement/green-worker.md (2.6k)
        participant E as budget-executor<br/>agents/{harness}/budget-executor.md (0.5k)
    end
    U->>C: /sai-deep-review <name> [options]
    C->>U: Start round (discard, expert answer, audit selection)
    U-->>C: answers
    C->>RV: review the scope (review mode)
    RV-->>C: review.md (+ Surface touched triage)
    C->>C: temporary commit of review · triage
    par each selected and activated audit
        C->>AU: audit the same scope
        AU-->>C: {audit}.md
    end
    C->>C: temporary commit per audit (security, performance, accessibility)
    opt answer auto / ask
        C->>X: Assessment: mark EXCLUDED findings
        X-->>C: marks on report headings
    end
    C->>C: temporary commit of assessment
    opt at least one open fixable finding
        C->>G: fix segment (one step per finding)
        G-->>C: fixes + FIXED marks
        opt answer auto / ask
            C->>X: expert stage over the fix build
            X-->>C: changes
            C->>G: expert-change list
            G-->>C: accept / reject
        end
    end
    C->>C: decision records
    C->>E: final verification (full suite only if production changed)
    E-->>C: results
    C->>C: squash → one commit
    C-->>U: report + Deep review done.
```

| Outcome | Last line |
|---|---|
| Completed (findings fixed, excluded, or none) | `Deep review done.` |
| Empty diff (`outcome: no-changes`) | `Deep review done.`, with no review, audit, or fix |
| Segment 1 or the fix segment failed, stopped, or blocked; Error close | its report, no closing line |

> **Links:** [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-5-security-worker](../workers/sai-5-security-worker.md) ·
> [sai-6-performance-worker](../workers/sai-6-performance-worker.md) ·
> [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [budget-executor](../workers/budget-executor.md)

## Load tree

Root: `commands/claude/sai-deep-review.md`, installed as `commands/sai-deep-review.md`. Always loaded: 282.7k; with every on-demand file: 366.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 38 nodes, 11 conditional, 5 skills, 0 unresolved, 366.3k chars
commands/sai-deep-review.md  (1.0k)
  [skill] fetch
  sai/commands/deep-review/coordinator.md  (38.0k)
    sai/policies/public-chat.md  (7.1k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.7k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/finding-state.md  (3.5k)
    sai/policies/stage-machine-steps.md  (5.6k)
      sai/policies/stage-machine.md  (12.5k)
    sai/policies/worker-report-transport.md  (12.1k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.3k)
    sai/policies/adversarial-expert-review.md  (27.1k)
      sai/orchestration/workers/bindings/adversarial-expert-review-worker.md  (2.6k)
        sai/policies/worker-lifecycle.md  (17.1k)
        ? sai/policies/opencode-dispatch.md  (6.8k)
      ? sai/policies/stage-machine-documents.md  (10.0k)
        ? sai/policies/tool-results.md  (3.0k)
    sai/commands/review/coordinator.md  (13.5k)
      sai/policies/obstacle-escalation.md  (6.4k)
      sai/commands/review/options.md  (0.8k)
      sai/policies/prereqs-check.md  (1.9k)
      sai/policies/prereqs-paths.md  (0.8k)
      sai/orchestration/workers/bindings/review-worker.md  (2.6k)
    sai/commands/build/expert-review-checkpoint.md  (9.8k)
    sai/policies/decision-record-creation.md  (5.0k)
    sai/commands/build/coordinator.md  (21.7k)
      sai/commands/implement/coordinator.md  (52.6k)
        [skill] budget-executor
        [skill] budget-explorer
        sai/policies/test-execution.md  (15.4k)
        sai/policies/incremental-review.md  (4.7k)
        sai/policies/artifact-review-contract.md  (5.1k)
        sai/orchestration/workers/bindings/green-worker.md  (2.6k)
        ? sai/orchestration/workers/bindings/red-worker.md  (2.6k)
        ? sai/policies/inherent-risk.md  (5.2k)
        ? sai/policies/sai-learnings-format.md  (7.9k)
      ? sai/policies/change-telemetry.md  (15.9k)
      ? sai/commands/build/publication.md  (5.7k)
```

```mermaid
flowchart LR
    N0["commands/sai-deep-review.md (1.0k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/deep-review/coordinator.md (38.0k)<br/>deep-review card"]
        N3["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N10["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N11["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N12["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N16["policies/adversarial-expert-review.md (27.1k)<br/>expert review checkpoint"]
        N17["🔗 orchestration/workers/bindings/adversarial-expert-review-worker.md (2.6k)<br/>binding: creates sai-adversarial-expert-review-worker"]
        N18["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N22["🔗 commands/review/coordinator.md (13.5k)<br/>review segment"]
        N23["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N24["commands/review/options.md (0.8k)<br/>review scope options"]
        N25["policies/prereqs-check.md (1.9k)<br/>prereqs.js verdict literals"]
        N26["policies/prereqs-paths.md (0.8k)<br/>OpenSpec path table"]
        N27["🔗 orchestration/workers/bindings/review-worker.md (2.6k)<br/>binding: creates sai-4-review-worker"]
        N28["🔗 commands/build/expert-review-checkpoint.md (9.8k)<br/>expert and review stages"]
        N29["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N30["🔗 commands/build/coordinator.md (21.7k)<br/>build card"]
        N31["🔗 commands/implement/coordinator.md (52.6k)<br/>implement segment"]
        N32["🔗 budget-executor skill"]
        N33["🔗 budget-explorer skill"]
        N34["policies/test-execution.md (15.4k)<br/>choose, run, classify tests"]
        N35["policies/incremental-review.md (4.7k)<br/>review passes and deltas"]
        N36["policies/artifact-review-contract.md (5.1k)<br/>finding shape"]
        N37["🔗 orchestration/workers/bindings/green-worker.md (2.6k)<br/>binding: creates sai-3-green-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N13["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N14["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N15["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N19["policies/opencode-dispatch.md (6.8k)<br/>opencode-routed agents"]
        N20["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N21["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N38["🔗 orchestration/workers/bindings/red-worker.md (2.6k)<br/>binding: creates sai-3-red-worker"]
        N39["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N40["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
        N41["policies/change-telemetry.md (15.9k)<br/>telemetry.md"]
        N42["🔗 commands/build/publication.md (5.7k)<br/>PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N2 --> N9
    N2 --> N10
    N10 --> N11
    N2 --> N12
    N12 -.->|"saving a report as a routed worker"| N13
    N12 -.->|"subagent operation or report receipt"| N14
    N12 -.->|"dispatching a budget agent"| N15
    N2 --> N16
    N16 --> N17
    N17 --> N18
    N17 -.->|"route query answers opencode"| N19
    N16 -.->|"document registration, amendment, or export"| N20
    N20 -.->|"before reading a tool result"| N21
    N2 --> N22
    N22 --> N23
    N22 --> N24
    N22 --> N25
    N22 --> N26
    N22 --> N27
    N2 --> N28
    N2 --> N29
    N2 --> N30
    N30 --> N31
    N31 --> N32
    N31 --> N33
    N31 --> N34
    N31 --> N35
    N31 --> N36
    N31 --> N37
    N31 -.->|"a finding first needs a test"| N38
    N31 -.->|"Close 1, audit finding fixed"| N39
    N31 -.->|"Close 2, a deviation qualifies"| N40
    N30 -.->|"after the final commit"| N41
    N30 -.->|"answer yes or draft, build completed"| N42
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N13,N14,N15,N19,N20,N21,N38,N39,N40,N41,N42 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](../coordinators/implement-segment.md) ·
> [review-segment](../coordinators/review-segment.md) ·
> [sai-build](../coordinators/sai-build.md) ·
> [sai-deep-review](../coordinators/sai-deep-review.md) ·
> [build-publication](../shared/build-publication.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` coordinator (the card) | [coordinators/sai-deep-review.md](../coordinators/sai-deep-review.md) |
| Review segment, audit cycle | [review-segment](../coordinators/review-segment.md) · [audit-cycle](../coordinators/audit-cycle.md) |
| Implement segment (fix), `/sai-build` coordinator (expert stage, final verification) | [implement-segment](../coordinators/implement-segment.md) · [sai-build](../coordinators/sai-build.md) |
| Review and audit workers | [sai-4-review-worker](../workers/sai-4-review-worker.md) · [sai-5-security-worker](../workers/sai-5-security-worker.md) · [sai-6-performance-worker](../workers/sai-6-performance-worker.md) · [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) |
| Build workers | [sai-3-green-worker](../workers/sai-3-green-worker.md) · [sai-3-red-worker](../workers/sai-3-red-worker.md) |
| `sai-adversarial-expert-review-worker`, `budget-executor` | [expert](../workers/sai-adversarial-expert-review-worker.md) · [budget-executor](../workers/budget-executor.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `/sai-build` (shares the build state) | [commands/sai-build.md](sai-build.md) |

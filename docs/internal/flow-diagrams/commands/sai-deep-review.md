# `/sai-deep-review`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 171.0k; with every on-demand file: 324.4k. |
| Wrappers | `commands/claude/sai-deep-review.md`, `commands/opencode/sai-deep-review.md` |
| Card | `sai/commands/deep-review/coordinator.md` → [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) |
| Segments | [review segment](../coordinators/review-segment.md) → [audit cycles](../coordinators/audit-cycle.md) (parallel) → Assessment → [implement segment](../coordinators/implement-segment.md) (fix) → expert stage ([`/sai-build` coordinator](../coordinators/sai-build.md) § 3) |
| State machines | `implement-run@1` (key `implement-{name}`, `build_owner` `deep-review`), `review-steps@1`, `{audit}-steps@1` per audit, `red-steps@1`, `green-steps@1` |
| User page | [`docs/commands/sai-deep-review.md`](../../../commands/sai-deep-review.md) |

## Role

Reviews a change, runs the audits the user selected and the review flags,
lets an expert decide which findings get fixed, fixes them through
the implement segment, has the expert agent that build, and squashes every
commit of the run into one local commit. It asks only at Start (one round), and
`--unattended` asks nothing from Start to Close.

## 1. Invocation and Start

**Prompts:** Always loaded: 50.3k; with every on-demand file: 50.3k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-deep-review.md (1.0k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name deep-review, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["deep-review/coordinator.md (37.1k) › § Start"]
        S1["1. Options = union of review, security, performance,<br/>accessibility options.md (1.0k) + --expert, --unattended"]
        S1 -->|"unknown, --full + --parent-branch,<br/>--unattended + --expert ask"| BAD["Cannot start /sai-deep-review: … (end)"]
        S1 --> S2["🔗 2. Resolve the change name (as the review segment does)"]
        S2 --> S3[["🔗 3. Start round (section 2)"]]
        S3 --> S4>"4. Bind the review run<br/>build-open prepare · worktree, base and expert answer"]
        S4 -->|retry| RE[["🔗 § Re-entry (sai-deep-review coordinator § 5)"]]
        S4 --> S5[["🔗 5. Review segment<br/>review/coordinator.md (11.3k) with {options-for-review}"]]
    end
```

> **Links:** [fetch](../skills/fetch.md) ·
> [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) ·
> [review segment](../coordinators/review-segment.md) ·
> [section 2](#2-start-round)

## 2. Start round

**Prompts:** Always loaded: 37.1k; with every on-demand file: 38.1k.

```mermaid
flowchart TD
    subgraph SR["deep-review/coordinator.md (37.1k) › § Start › 3. Start round"]
        R>"sai-state implement-inspect"]
        R --> OWN{"Verified ownership?"}
        OWN -->|unsafe| STOP["Stop"]
        OWN -.->|conflict| DQ(["🔗 implement-ownership.md (1.1k)<br/>Native: Discard and start / Stop"])
        DQ -->|"stop, cancelled, unavailable, unattended"| STOP
        DQ -->|confirmed| RET>"sai-state implement-discard<br/>restore swaps · retire · return new verdict"]
        OWN -->|no| ER
        RET --> ER{"Expert agent answer<br/>--expert → recorded → expert.deepReview"}
        ER --> UN{"--unattended?"}
        UN -->|no| Q(["¶ Without --unattended: one round<br/>expert question (if unresolved): No / decide / ask me ·<br/>audit multi-select: Security, Performance, Accessibility"])
        UN -->|yes| DEF["¶ With --unattended<br/>no answer → auto · ask applied as auto ·<br/>every audit the triage activates"]
        Q -->|"no audit selected"| EMPTY["¶ Empty selection<br/>Nothing to review … (end)"]
        Q --> REC["Hold selected audits and expert answer for preparation"]
        DEF --> REC
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DQ lazy
```

A rerun that reuses `review.md` marks each audit whose triage value is `Yes` as
`(Recommended)` in the multi-select.

> **Links:** [shared Implement ownership conflict](../shared/implement-ownership.md)

## 3. Run and close

**Prompts:** Always loaded: 60.8k; with every on-demand file: 60.8k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-deep-review<br/>deep-review/coordinator.md (37.1k)
    box rgba(37,99,235,0.12) Subagents
        participant RV as sai-4-review-worker<br/>review/worker.md (5.9k)
        participant AU as sai-5/6/7 audit workers<br/>security/worker.md (1.4k)<br/>performance/worker.md (1.5k)<br/>accessibility/worker.md (2.1k)
        participant X as expert agenter<br/>expert/worker.md (9.8k)
        participant G as sai-3-green-worker (+ sai-3-red-worker)<br/>implement/green-worker.md (3.0k)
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
    C->>C: final verification (full suite only if production changed)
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
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [budget-executor](../workers/budget-executor.md)

## Load tree

Root: `commands/claude/sai-deep-review.md`, installed as `commands/sai-deep-review.md`. Always loaded: 171.0k; with every on-demand file: 324.4k.

Raw `fetch.js` output:

```text
graph: 1 entries, 41 nodes, 22 conditional, 5 skills, 0 unresolved, 324.2k chars
commands/sai-deep-review.md  (1.0k)
  [skill] fetch
  sai/commands/deep-review/coordinator.md  (37.1k)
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
      ? sai/policies/worker-report-budget.md  (5.4k)
    sai/policies/expert.md  (10.7k)
      sai/orchestration/workers/bindings/expert-worker.md  (3.4k)
        sai/policies/worker-lifecycle.md  (17.5k)
    sai/commands/review/coordinator.md  (11.3k)
      sai/policies/obstacle-escalation.md  (6.4k)
      sai/commands/review/options.md  (0.8k)
      sai/orchestration/workers/bindings/review-worker.md  (3.4k)
    sai/policies/chat-language.md  (3.0k)
    sai/commands/build/expert-checkpoint.md  (12.9k)
    sai/policies/decision-record-creation.md  (5.0k)
    sai/commands/build/coordinator.md  (15.7k)
      ? sai/policies/publication-answer.md  (2.9k)
      ? sai/policies/question-rounds.md  (2.2k)
      ? sai/policies/question-context.md  (2.0k)
      ? sai/policies/change-telemetry.md  (4.8k)
      ? sai/commands/build/publication.md  (5.6k)
    ? sai/policies/implement-ownership.md  (1.1k)
    ? sai/commands/implement/coordinator.md  (47.8k)
      ? [skill] budget-executor
      ? [skill] budget-explorer
      ? sai/policies/test-execution.md  (15.5k)
        ? sai/policies/tool-results.md  (3.0k)
      ? sai/policies/incremental-review.md  (4.4k)
      ? sai/policies/artifact-review-contract.md  (4.8k)
      ? sai/orchestration/workers/bindings/green-worker.md  (3.4k)
        ? sai/policies/worker-report-receiver.md  (20.2k)
        ? sai/policies/opencode-dispatch.md  (7.3k)
      ? sai/commands/implement/proof.md  (3.3k)
      ? sai/orchestration/workers/bindings/red-worker.md  (3.4k)
      ? sai/policies/inherent-risk.md  (5.2k)
      ? sai/policies/sai-learnings-format.md  (7.9k)
```

```mermaid
flowchart LR
    N0["commands/sai-deep-review.md (1.0k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/deep-review/coordinator.md (37.1k)<br/>deep-review card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N9["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N10["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N11["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N12["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N15["policies/expert.md (10.7k)<br/>expert checkpoint"]
        N16["🔗 orchestration/workers/bindings/expert-worker.md (3.4k)<br/>binding: creates sai-expert-worker"]
        N17["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
        N18["🔗 commands/review/coordinator.md (11.3k)<br/>review segment"]
        N19["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N20["commands/review/options.md (0.8k)<br/>review scope options"]
        N21["🔗 orchestration/workers/bindings/review-worker.md (3.4k)<br/>binding: creates sai-4-review-worker"]
        N22["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N23["🔗 commands/build/expert-checkpoint.md (12.9k)<br/>expert and review stages"]
        N24["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N25["🔗 commands/build/coordinator.md (15.7k)<br/>build card"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N13["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N14["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N26["🔗 policies/publication-answer.md (2.9k)<br/>publication choice and target authorization"]
        N27["policies/question-rounds.md (2.2k)"]
        N28["policies/question-context.md (2.0k)<br/>question shape"]
        N29["policies/change-telemetry.md (4.8k)<br/>telemetry.md"]
        N30["🔗 commands/build/publication.md (5.6k)<br/>PR publication"]
        N31["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N32["🔗 commands/implement/coordinator.md (47.8k)<br/>implement segment"]
        N33["🔗 budget-executor skill"]
        N34["🔗 budget-explorer skill"]
        N35["policies/test-execution.md (15.5k)<br/>choose, run, classify tests"]
        N36["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N37["policies/incremental-review.md (4.4k)<br/>review passes and deltas"]
        N38["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N39["🔗 orchestration/workers/bindings/green-worker.md (3.4k)<br/>binding: creates sai-3-green-worker"]
        N40["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N41["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N42["commands/implement/proof.md (3.3k)<br/>worker test runs with execution proof"]
        N43["🔗 orchestration/workers/bindings/red-worker.md (3.4k)<br/>binding: creates sai-3-red-worker"]
        N44["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N45["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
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
    N12 -.->|"dispatching a budget agent"| N14
    N2 --> N15
    N15 --> N16
    N16 --> N17
    N2 --> N18
    N18 --> N19
    N18 --> N20
    N18 --> N21
    N2 --> N22
    N2 --> N23
    N2 --> N24
    N2 --> N25
    N25 -.->|"when publication choice or target needs it"| N26
    N25 -.->|"on demand"| N27
    N25 -.->|"on demand"| N28
    N25 -.->|"after the final commit"| N29
    N25 -.->|"answer yes or draft, build completed"| N30
    N2 -.->|"verified ownership conflict"| N31
    N2 -.->|"startable plan and findings left to fix"| N32
    N32 --> N33
    N32 --> N34
    N32 --> N35
    N35 -.->|"before reading a tool result"| N36
    N32 --> N37
    N32 --> N38
    N32 --> N39
    N39 -.->|"subagent operation or report receipt"| N40
    N39 -.->|"route query answers opencode"| N41
    N32 -.->|"first worker run of a step's tests"| N42
    N32 -.->|"a step first needs a test written or corrected"| N43
    N32 -.->|"Close 1, audit finding fixed"| N44
    N32 -.->|"Close 2, a deviation qualifies"| N45
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N13,N14,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42,N43,N44,N45 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](../coordinators/implement-segment.md) ·
> [review-segment](../coordinators/review-segment.md) ·
> [sai-build](../coordinators/sai-build.md) ·
> [sai-deep-review](../coordinators/sai-deep-review.md) ·
> [build-publication](../shared/build-publication.md) ·
> [implement-ownership](../shared/implement-ownership.md) ·
> [publication-answer](../shared/publication-answer.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` coordinator (the card) | [coordinators/sai-deep-review.md](../coordinators/sai-deep-review.md) |
| Review segment, audit cycle | [review-segment](../coordinators/review-segment.md) · [audit-cycle](../coordinators/audit-cycle.md) |
| Implement segment (fix), `/sai-build` coordinator (expert stage, final verification) | [implement-segment](../coordinators/implement-segment.md) · [sai-build](../coordinators/sai-build.md) |
| Review and audit workers | [sai-4-review-worker](../workers/sai-4-review-worker.md) · [sai-5-security-worker](../workers/sai-5-security-worker.md) · [sai-6-performance-worker](../workers/sai-6-performance-worker.md) · [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) |
| Build workers | [sai-3-green-worker](../workers/sai-3-green-worker.md) · [sai-3-red-worker](../workers/sai-3-red-worker.md) |
| `sai-expert-worker`, `budget-executor` | [expert](../workers/sai-expert-worker.md) · [budget-executor](../workers/budget-executor.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `/sai-build` (shares the build state) | [commands/sai-build.md](sai-build.md) |

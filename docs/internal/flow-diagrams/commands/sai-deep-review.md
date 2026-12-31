# `/sai-deep-review`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 84.3k; with every on-demand file: 303.0k. |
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

**Prompts:** Always loaded: 30.5k; with every on-demand file: 30.5k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-deep-review.md (1.0k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name deep-review, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["deep-review/coordinator.md (25.5k) › § Start"]
        S1>"1. invocation.js deep-review<br/>grammar · change name · proposal.md ·<br/>parent branch of a diff scope (change-base.js) · options_for"]
        S1 -->|"ok: false"| BAD["Cannot start /sai-deep-review: … (end, nothing written)"]
        S1 --> S2>"2. sai-state implement-inspect --caller deep-review [--expert]<br/>ownership · expert answer (flag → recorded → expert.deepReview)"]
        S2 --> S3[["🔗 3. Start round (section 2)"]]
        S3 --> S4>"4. Bind the review run<br/>build-open prepare · plan-git.js baseline --adopt-head"]
        S4 -->|retry| RE[["🔗 § Re-entry (sai-deep-review coordinator)"]]
        S4 --> S5[["🔗 5. Review segment<br/>review/coordinator.md (4.1k) with options_for.review"]]
    end
```

- Why one tool call at step 1: the grammar, the stop texts, the change name, and
  the parent branch every segment shares are deterministic, so `invocation.js`
  owns them and the card keeps only the call.

> **Links:** [fetch](../skills/fetch.md) ·
> [`/sai-deep-review` coordinator](../coordinators/sai-deep-review.md) ·
> [review segment](../coordinators/review-segment.md) ·
> [section 2](#2-start-round)

## 2. Start round

**Prompts:** Always loaded: 25.5k; with every on-demand file: 36.5k.

```mermaid
flowchart TD
    subgraph SR["deep-review/coordinator.md (25.5k) › § Start › 2. and 3. Start round"]
        R>"sai-state implement-inspect"]
        R --> OWN{"Verified ownership?"}
        OWN -->|unsafe| STOP["Stop"]
        OWN -.->|conflict| DQ(["🔗 implement-ownership.md (1.1k)<br/>Native: Discard and start / Stop"])
        DQ -->|"stop, cancelled, unavailable, unattended"| STOP
        DQ -->|confirmed| RET>"sai-state implement-discard<br/>restore swaps · retire · return new verdict"]
        OWN -->|no| ER
        RET --> ER{"Verdict: answers.expert,<br/>or expert in questions"}
        ER --> UN{"--unattended?"}
        UN -->|no| Q(["¶ Without --unattended: one native call<br/>expert question (only when pending) ·<br/>audit multi-select: Security, Performance, Accessibility"])
        Q -.->|"expert question pending"| EXP["expert.md (10.0k) › § The answer<br/>its Start question"]
        UN -->|yes| DEF["¶ With --unattended<br/>no answer → auto · ask applied as auto ·<br/>every audit the triage activates"]
        Q -->|"no audit selected"| EMPTY["¶ Empty selection<br/>Nothing to review … (end)"]
        Q --> REC["Hold selected audits and the applied answer for preparation"]
        DEF --> REC
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DQ,EXP lazy
```

A rerun that reuses `review.md` marks each audit whose `surface_touched` value
(`lint.js review-report`) is `Yes` as `(Recommended)` in the multi-select.

> **Links:** [shared Implement ownership conflict](../shared/implement-ownership.md)

## 3. Run and close

**Prompts:** Always loaded: 50.0k; with every on-demand file: 50.0k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-deep-review<br/>deep-review/coordinator.md (25.5k)
    box rgba(37,99,235,0.12) Subagents
        participant RV as sai-4-review-worker<br/>review/worker.md (4.9k)
        participant AU as sai-5/6/7 audit workers<br/>security/worker.md (1.5k)<br/>performance/worker.md (1.6k)<br/>accessibility/worker.md (2.1k)
        participant X as expert agent<br/>expert/worker.md (10.6k)
        participant G as sai-3-green-worker (+ sai-3-red-worker)<br/>implement/green-worker.md (3.8k)
    end
    U->>C: /sai-deep-review <name> [options]
    C->>C: invocation.js deep-review · implement-inspect
    C->>U: Start round (discard, expert answer, audit selection)
    U-->>C: answers
    C->>C: build-open prepare · plan-git.js baseline
    C->>RV: review the scope (resolved --parent-branch)
    RV-->>C: review.md (lint.js review-report before completed)
    C->>C: lint.js review-report · checkpoint review · triage (surface_touched)
    opt accessibility activated, --runtime without --url, not --unattended
        C->>U: dev-server URL (or decline)
        U-->>C: URL / decline
    end
    par each selected and activated audit
        C->>AU: audit the same scope
        AU-->>C: {audit}.md
    end
    C->>C: checkpoint per audit (security, performance, accessibility)
    C->>C: finding-marks.js list · file-manifest.js startable
    opt answer auto / ask
        C->>C: plan-git.js snapshot --preserve-file (reports)
        C->>X: Assessment: mark EXCLUDED findings
        X-->>C: marks on report headings
        C->>C: finding-marks.js verify --repair · plan-git.js scope
    end
    C->>C: checkpoint assessment (one per marked report)
    opt finding-marks.js list counts open findings
        C->>G: fix segment (one step per finding)
        G-->>C: fixes + FIXED marks
        opt answer auto / ask
            C->>X: expert stage over the fix build (checkpoint card)
            X-->>C: changes
            C->>G: expert-change list
            G-->>C: accept / reject
        end
        C->>C: decision records · checkpoint
        C->>C: final verification (full suite only if production changed)
    end
    C->>C: plan-git.js finalize → one commit · build_reset
    C-->>U: one report + Deep review done.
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

Root: `commands/claude/sai-deep-review.md`, installed as `commands/sai-deep-review.md`. Always loaded: 84.3k; with every on-demand file: 303.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 46 nodes, 33 conditional, 5 skills, 0 unresolved, 302.9k chars
commands/sai-deep-review.md  (1.0k)
  [skill] fetch
  sai/commands/deep-review/coordinator.md  (25.5k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/finding-state.md  (3.4k)
    sai/policies/stage-machine-steps.md  (3.6k)
      sai/policies/stage-machine.md  (5.9k)
    sai/policies/subagent-coordinator.md  (10.2k)
    sai/policies/chat-language.md  (3.1k)
    sai/commands/review/coordinator.md  (4.1k)
      sai/policies/obstacle-escalation.md  (6.4k)
      sai/orchestration/workers/bindings/review-worker.md  (1.8k)
    ? sai/policies/implement-ownership.md  (1.1k)
    ? sai/policies/expert.md  (10.0k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
        ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/commands/audit/coordinator.md  (4.6k)
    ? sai/commands/implement/coordinator.md  (52.1k)
      ? [skill] budget-executor
      ? [skill] budget-explorer
      ? sai/policies/test-execution.md  (16.8k)
        ? sai/policies/tool-results.md  (3.2k)
      ? sai/policies/incremental-review.md  (4.5k)
      ? sai/policies/artifact-review-contract.md  (4.8k)
      ? sai/policies/context-rotation.md  (3.9k)
      ? sai/orchestration/workers/bindings/green-worker.md  (1.8k)
      ? sai/commands/implement/proof.md  (3.5k)
      ? sai/orchestration/workers/bindings/red-worker.md  (1.8k)
      ? sai/policies/inherent-risk.md  (5.2k)
      ? sai/policies/sai-learnings-format.md  (6.9k)
      ? sai/policies/decision-record-creation.md  (5.1k)
    ? sai/commands/build/expert-checkpoint.md  (17.4k)
    ? sai/commands/build/coordinator.md  (18.4k)
      ? sai/policies/unattended-run.md  (4.3k)
      ? sai/policies/publication-answer.md  (3.4k)
      ? sai/policies/question-rounds.md  (2.4k)
      ? sai/policies/question-context.md  (2.0k)
      ? sai/policies/change-telemetry.md  (3.8k)
      ? sai/commands/build/archive.md  (5.2k)
        ? sai/policies/foreign-index-preservation.md  (2.9k)
        ? sai/commands/archive/archive-commit-gate.instructions.md  (3.3k)
        ? sai/policies/no-commit-guard.md  (11.0k)
        ? sai/orchestration/workers/bindings/archive-worker.md  (1.8k)
      ? sai/commands/build/publication.md  (5.3k)
      ? sai/policies/implementation-closing-report.md  (5.3k)
```

```mermaid
flowchart LR
    N0["commands/sai-deep-review.md (1.0k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/deep-review/coordinator.md (25.5k)<br/>deep-review card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/tool-source.md (1.6k)"]
        N10["policies/finding-state.md (3.4k)<br/>open, fixed, excluded findings"]
        N11["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N12["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N13["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N14["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N15["🔗 commands/review/coordinator.md (4.1k)<br/>review segment"]
        N16["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N17["🔗 orchestration/workers/bindings/review-worker.md (1.8k)<br/>binding: creates sai-4-review-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N18["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N19["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N20["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N21["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N22["🔗 commands/audit/coordinator.md (4.6k)<br/>audit cycle"]
        N23["🔗 commands/implement/coordinator.md (52.1k)<br/>implement segment"]
        N24["🔗 budget-executor skill"]
        N25["🔗 budget-explorer skill"]
        N26["policies/test-execution.md (16.8k)<br/>choose, run, classify tests"]
        N27["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N28["policies/incremental-review.md (4.5k)<br/>review passes and deltas"]
        N29["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N30["policies/context-rotation.md (3.9k)"]
        N31["🔗 orchestration/workers/bindings/green-worker.md (1.8k)<br/>binding: creates sai-3-green-worker"]
        N32["commands/implement/proof.md (3.5k)<br/>worker test runs with execution proof"]
        N33["🔗 orchestration/workers/bindings/red-worker.md (1.8k)<br/>binding: creates sai-3-red-worker"]
        N34["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N35["policies/sai-learnings-format.md (6.9k)<br/>SAI_LEARNINGS.md format"]
        N36["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N37["🔗 commands/build/expert-checkpoint.md (17.4k)<br/>expert and review stages"]
        N38["🔗 commands/build/coordinator.md (18.4k)<br/>build card"]
        N39["policies/unattended-run.md (4.3k)"]
        N40["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N41["policies/question-rounds.md (2.4k)"]
        N42["policies/question-context.md (2.0k)<br/>question shape"]
        N43["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N44["commands/build/archive.md (5.2k)"]
        N45["policies/foreign-index-preservation.md (2.9k)<br/>keep foreign staged entries"]
        N46["commands/archive/archive-commit-gate.instructions.md (3.3k)<br/>post-archive commit gate"]
        N47["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N48["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
        N49["🔗 commands/build/publication.md (5.3k)<br/>PR publication"]
        N50["policies/implementation-closing-report.md (5.3k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N7 --> N9
    N2 --> N10
    N2 --> N11
    N11 --> N12
    N2 --> N13
    N2 --> N14
    N2 --> N15
    N15 --> N16
    N15 --> N17
    N2 -.->|"verified ownership conflict"| N18
    N2 -.->|"expert question pending, or an expert pass"| N19
    N19 --> N20
    N20 -.->|"route query answers opencode"| N21
    N2 -.->|"triage activates an audit"| N22
    N2 -.->|"startable plan and findings left to fix"| N23
    N23 --> N24
    N23 --> N25
    N23 --> N26
    N26 -.->|"before reading a tool result"| N27
    N23 --> N28
    N23 --> N29
    N23 --> N30
    N23 --> N31
    N23 -.->|"first worker run of a step's tests"| N32
    N23 -.->|"a step first needs a test written or corrected"| N33
    N23 -.->|"Close 1, audit finding fixed"| N34
    N23 -.->|"Close 2, a deviation qualifies"| N35
    N23 -.->|"Close 3, invoked directly"| N36
    N2 -.->|"applied auto or ask after the fix segment"| N37
    N2 -.->|"final verification, segment 5 ran"| N38
    N38 -.->|"on demand"| N39
    N38 -.->|"when publication choice or target needs it"| N40
    N38 -.->|"on demand"| N41
    N38 -.->|"on demand"| N42
    N38 -.->|"after the final commit"| N43
    N38 -.->|"on demand"| N44
    N44 -.->|"on demand"| N45
    N44 -.->|"on demand"| N46
    N44 -.->|"on demand"| N47
    N44 -.->|"on demand"| N48
    N38 -.->|"answer yes or draft, build completed"| N49
    N38 -.->|"on demand"| N50
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42,N43,N44,N45,N46,N47,N48,N49,N50 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [audit-cycle](../coordinators/audit-cycle.md) ·
> [implement-segment](../coordinators/implement-segment.md) ·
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
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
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

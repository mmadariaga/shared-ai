# `/sai-deep-review` coordinator

| | |
|---|---|
| Kind | Coordinator card, followed in the main session of `/sai-deep-review` |
| Size | Always loaded: 143.1k; with every on-demand file: 261.5k. |
| Card | `sai/commands/deep-review/coordinator.md` |
| Segments | [review segment](review-segment.md) · [audit cycle](audit-cycle.md) × the activated audits · [implement segment](implement-segment.md) as the fix segment |
| Borrowed from `/sai-build` | [`/sai-build` coordinator](sai-build.md): `expert-checkpoint.md` § Expert stage (no review stage), § Final verification and final commit |
| State machine | `implement-run@1`, session key `implement-{name}`, `build_owner` `deep-review`; closed at the completed Close |
| Command page | [commands/sai-deep-review.md](../commands/sai-deep-review.md) (wrapper, Start round) |

## Role

Chains seven segments in one session: review, triage, parallel audits,
Assessment pass, fix segment, expert stage, decision records and final commit.
Every segment's commit is a temporary commit that advances `build_head`; the
final commit squashes them all from `build_base`. An interrupted run resumes
from the reports and temporary commits it already has (§ Re-entry).

## 1. Segments

**Prompts:** Always loaded: 93.6k; with every on-demand file: 93.6k.

```mermaid
flowchart TD
    subgraph SEG["coordinator.md (36.6k) › § Segments"]
        G1[["🔗 1. Review segment<br/>review/coordinator.md (10.0k): review.md"]]
        G1 -->|"outcome: no-changes"| CLOSE
        G1 --> G2[["🔗 2. Triage (section 2)"]]
        G2 --> G3[["🔗 3. Audits, in parallel (section 2)"]]
        G3 --> G4[["🔗 4. Assessment pass (section 3)"]]
        G4 -->|"no open fixable finding"| G7
        G4 --> G5[["🔗 5. Implement segment as the fix segment<br/>implement/coordinator.md (47.0k), Composition reports"]]
        G5 --> G6[["🔗 6. Expert stage (section 4)"]]
        G6 --> G7[["🔗 7. Decision records and final verification (section 4)"]]
        G7 --> CLOSE["§ Close<br/>Deep review done."]
    end
```

A segment starts only when the previous one completed. Segment 1 or 5 ending
blocked, stopped, or with a failed precondition ends the run with no closing
line; under `--unattended` an escalation takes the stop path and keeps the
temporary commits.

> **Links:** [review segment](review-segment.md) ·
> [implement segment](implement-segment.md) ·
> [section 2](#2-triage-and-audits) · [section 3](#3-assessment-pass) ·
> [section 4](#4-fix-expert-stage-and-final-commit)

## 2. Triage and audits

**Prompts:** Always loaded: 48.5k; with every on-demand file: 48.5k.

```mermaid
flowchart TD
    subgraph TR["coordinator.md (36.6k) › § Triage"]
        T1["Read the three **Surface touched:** values of review.md"]
        T1 --> T2{"Yes / No / illegible"}
        T2 -->|"Yes and selected at Start"| ACT["Activated, fixed order:<br/>security → performance → accessibility"]
        T2 -->|"illegible"| WARN["Warning line, audit does not run"]
        T1 -->|"review.md missing, none legible"| EC["¶ Error close (end, no closing line)"]
    end
    ACT --> URL
    subgraph AU["coordinator.md (36.6k) › § Audits"]
        URL(["¶ Accessibility URL<br/>--runtime without --url, not --unattended"])
        URL --> PC["🔗 ¶ Parallel cycles<br/>audit/coordinator.md (11.9k) read by section · one binding per audit ·<br/>all creations in one same-turn batch"]
        PC --> WK["🔗 sai-5-security-worker · sai-6-performance-worker ·<br/>sai-7-accessibility-worker run in parallel"]
        WK --> SER["Coordinator serializes: receive, sai-state emit,<br/>verify, commit, in the fixed order"]
        SER --> TC[("temporary commit of {audit} · emit build_head")]
        WK -.->|"needs_input"| DIFF["¶ Differences from the standalone audit<br/>answer from artifacts, ask only that audit,<br/>--unattended: best reading as assumption"]
        WK -.->|"failed / budget exhausted"| FAIL["Audit recorded failed, others finish"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class PC,WK,DIFF subagent
```

> **Links:** [audit cycle](audit-cycle.md) ·
> [sai-5-security-worker](../workers/sai-5-security-worker.md) ·
> [sai-6-performance-worker](../workers/sai-6-performance-worker.md) ·
> [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md)

## 3. Assessment pass

**Prompts:** Always loaded: 36.6k; with every on-demand file: 36.6k.

The reports of the run are `review.md` plus each audit that completed (or whose
report a rerun reused). Fixable, open, Question, and the marks mean what
`finding-state.md` says.

```mermaid
flowchart TD
    subgraph FX["coordinator.md (36.6k) › § Fixing"]
        ST>"¶ Startable check<br/>file-manifest.js startable --json --cwd <project-root>"]
        ST -->|"ok: false"| CL["🔗 Final commit only (section 4)<br/>Close prints the tool's message"]
    end
    ST -->|"ok: true"| ANS
    subgraph AP["coordinator.md (36.6k) › § Fixing › § Assessment pass"]
        ANS{"Expert agent answer"}
        ANS -->|no| SELF["¶ Under no<br/>coordinator judges each unmarked fixable finding"]
        ANS -->|"auto / ask"| E1["1. Copy ignored reports into the build dir"]
        E1 --> E2["🔗 2. Open a report dir · create sai-expert-worker (expert-worker binding)<br/>creation message: Mode: assessment, Product = Allowed write paths = the reports"]
        E2 --> E3["3. Check the changes: only EXCLUDED marks the findings name<br/>(undo anything else = obstacle)"]
        E3 --> E4["4. Verify each finding against the reports"]
        E4 --> E6(["6. Under ask: keep / lift all / name identifiers"])
        E6 --> E7["7. Dispose the Assessment expert"]
        SELF --> COM
        E7 --> COM["¶ Commits<br/>temporary commit of assessment per marked report"]
        COM --> NX{"¶ Next<br/>unmarked fixable findings > 0?"}
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class E2 subagent
```

The startable check is the shared read-only `startable` subcommand of
`file-manifest.js`: it requires `proposal.md`, `tasks.md`, a spec file or
`skip_specs: true`, and a current, nonempty plan with tests or closure criteria.
On a refusal the run goes straight to the reports-only final commit, skipping
Assessment, fixing, and the expert stage. Close prints the tool's `message`,
headed `Cannot fix {name}:`.

A first invalid expert report goes back once to the same expert
(`expert.md` § Worker pass). A report that stays invalid, or a missing or failed
one (E13), stops the run with no final commit; the coordinator never falls back
to its own pass.

> **Links:** [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [section 4](#4-fix-expert-stage-and-final-commit)

## 4. Fix, expert stage, and final commit

**Prompts:** Always loaded: 69.6k; with every on-demand file: 116.6k.

```mermaid
flowchart TD
    subgraph FS["coordinator.md (36.6k) › § Fixing › § Fix segment"]
        F1["🔗 implement/coordinator.md (47.0k), loaded on demand<br/>build-open fix with held generation and scoped reports"]
        F1 --> F2["Implement takes the opening verdict and Composition reports ·<br/>FIXED marks · ratings block · no decision records ·<br/>step commits through plan-git.js --build-dir"]
    end
    F2 -->|fix completed| XS
    subgraph EX["coordinator.md (36.6k) › § Expert stage"]
        XS{"Answer"}
        XS -->|no| SK[("expert_checkpoint skipped")]
        XS -->|"auto / ask"| XR["🔗 build/expert-checkpoint.md (12.4k) § Expert stage<br/>expert vs the kept sai-3-green-worker · no review stage"]
        XR --> XD[("own product.txt · plan-git.js snapshot (preserved) and scope:<br/>unknown paths back to the expert · failed pass → restore ·<br/>temporary commit of expert stage · expert_checkpoint done")]
    end
    SK & XD --> D1
    subgraph DF["coordinator.md (36.6k) › § Decision records and final commit"]
        D1["1. Decision records<br/>decision-record-creation.md (5.0k), left uncommitted"]
        D1 --> D2["🔗 2. Final verification and final commit<br/>build/coordinator.md (15.6k) § Final verification and final commit<br/>full suite only if production changed (E9)"]
        D2 --> D3[("3. emit build_reset")]
    end
    REJECT["Startable check refused"] --> D2
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR,D2 subagent
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class F1 lazy
```

The final commit stays this command's own `git reset --soft` squash (never
`plan-git.js finalize`): it adds every report of the run, the marks, and the
ratings block to the squashed product paths and decision records.

> **Links:** [implement segment](implement-segment.md) ·
> [`/sai-build` coordinator](sai-build.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md)

## 5. Re-entry

**Prompts:** Always loaded: 36.6k; with every on-demand file: 36.6k.

```mermaid
flowchart TD
    subgraph RE["coordinator.md (36.6k) › § Re-entry"]
        R1["1. Answer and base<br/>recorded expert_answer and build_base reused"]
        R1 --> R2{"2. Review<br/>review.md legible?"}
        R2 -->|yes| R3["reuse it, no review"]
        R2 -->|no| R4["review runs again"]
        R3 & R4 --> R5["3. Audits<br/>an activated audit with a report keeps it"]
        R5 --> R6["4. Assessment<br/>only findings with no EXCLUDED or FIXED mark"]
        R6 --> R7["5. Fix segment and expert stage<br/>implement § Resuming · checkpoint recorded → skip"]
        R7 --> R8["6. Build state<br/>recorded build_head is the last temporary commit"]
    end
```

A rerun trusts a legible `review.md`; deleting it forces a fresh review.

> **Links:** none beyond this page.

## Load tree

Root: `sai/commands/deep-review/coordinator.md`, installed as `sai/commands/deep-review/coordinator.md`. Always loaded: 143.1k; with every on-demand file: 261.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 36 nodes, 19 conditional, 4 skills, 0 unresolved, 261.4k chars
sai/commands/deep-review/coordinator.md  (36.6k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  sai/policies/tool-resolution.md  (7.8k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/finding-state.md  (3.5k)
  sai/policies/stage-machine-steps.md  (3.6k)
    sai/policies/stage-machine.md  (5.9k)
  sai/policies/subagent-coordinator.md  (8.5k)
  sai/policies/expert.md  (10.6k)
    sai/orchestration/workers/bindings/expert-worker.md  (1.7k)
  sai/commands/review/coordinator.md  (10.0k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/commands/review/options.md  (0.8k)
    sai/orchestration/workers/bindings/review-worker.md  (1.7k)
  sai/policies/chat-language.md  (3.1k)
  sai/commands/build/expert-checkpoint.md  (12.4k)
  sai/policies/decision-record-creation.md  (5.0k)
  sai/commands/build/coordinator.md  (15.6k)
    ? sai/policies/publication-answer.md  (2.9k)
    ? sai/policies/question-rounds.md  (2.2k)
    ? sai/policies/question-context.md  (2.0k)
    ? sai/policies/change-telemetry.md  (4.8k)
    ? sai/commands/build/publication.md  (5.6k)
  ? sai/policies/implement-ownership.md  (1.1k)
  ? sai/commands/implement/coordinator.md  (47.0k)
    ? [skill] budget-executor
    ? [skill] budget-explorer
    ? sai/policies/test-execution.md  (15.6k)
      ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/incremental-review.md  (4.5k)
    ? sai/policies/artifact-review-contract.md  (4.8k)
    ? sai/orchestration/workers/bindings/green-worker.md  (1.7k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/commands/implement/proof.md  (3.3k)
    ? sai/orchestration/workers/bindings/red-worker.md  (1.7k)
    ? sai/policies/inherent-risk.md  (5.2k)
    ? sai/policies/sai-learnings-format.md  (7.9k)
```

```mermaid
flowchart LR
    N0["commands/deep-review/coordinator.md (36.6k)<br/>deep-review card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N6["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N7["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N8["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N9["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N10["policies/subagent-coordinator.md (8.5k)<br/>run, receive, and dispose workers"]
        N11["policies/expert.md (10.6k)<br/>expert checkpoint"]
        N12["🔗 orchestration/workers/bindings/expert-worker.md (1.7k)<br/>binding: creates sai-expert-worker"]
        N13["🔗 commands/review/coordinator.md (10.0k)<br/>review segment"]
        N14["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N15["commands/review/options.md (0.8k)<br/>review scope options"]
        N16["🔗 orchestration/workers/bindings/review-worker.md (1.7k)<br/>binding: creates sai-4-review-worker"]
        N17["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N18["🔗 commands/build/expert-checkpoint.md (12.4k)<br/>expert and review stages"]
        N19["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N20["🔗 commands/build/coordinator.md (15.6k)<br/>build card"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N21["🔗 policies/publication-answer.md (2.9k)<br/>publication choice and target authorization"]
        N22["policies/question-rounds.md (2.2k)"]
        N23["policies/question-context.md (2.0k)<br/>question shape"]
        N24["policies/change-telemetry.md (4.8k)<br/>telemetry.md"]
        N25["🔗 commands/build/publication.md (5.6k)<br/>PR publication"]
        N26["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N27["🔗 commands/implement/coordinator.md (47.0k)<br/>implement segment"]
        N28["🔗 budget-executor skill"]
        N29["🔗 budget-explorer skill"]
        N30["policies/test-execution.md (15.6k)<br/>choose, run, classify tests"]
        N31["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N32["policies/incremental-review.md (4.5k)<br/>review passes and deltas"]
        N33["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N34["🔗 orchestration/workers/bindings/green-worker.md (1.7k)<br/>binding: creates sai-3-green-worker"]
        N35["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N36["commands/implement/proof.md (3.3k)<br/>worker test runs with execution proof"]
        N37["🔗 orchestration/workers/bindings/red-worker.md (1.7k)<br/>binding: creates sai-3-red-worker"]
        N38["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N39["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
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
    N0 --> N11
    N11 --> N12
    N0 --> N13
    N13 --> N14
    N13 --> N15
    N13 --> N16
    N0 --> N17
    N0 --> N18
    N0 --> N19
    N0 --> N20
    N20 -.->|"when publication choice or target needs it"| N21
    N20 -.->|"on demand"| N22
    N20 -.->|"on demand"| N23
    N20 -.->|"after the final commit"| N24
    N20 -.->|"answer yes or draft, build completed"| N25
    N0 -.->|"verified ownership conflict"| N26
    N0 -.->|"startable plan and findings left to fix"| N27
    N27 --> N28
    N27 --> N29
    N27 --> N30
    N30 -.->|"before reading a tool result"| N31
    N27 --> N32
    N27 --> N33
    N27 --> N34
    N34 -.->|"route query answers opencode"| N35
    N27 -.->|"first worker run of a step's tests"| N36
    N27 -.->|"a step first needs a test written or corrected"| N37
    N27 -.->|"Close 1, audit finding fixed"| N38
    N27 -.->|"Close 2, a deviation qualifies"| N39
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](implement-segment.md) ·
> [review-segment](review-segment.md) ·
> [sai-build](sai-build.md) ·
> [build-publication](../shared/build-publication.md) ·
> [implement-ownership](../shared/implement-ownership.md) ·
> [publication-answer](../shared/publication-answer.md) ·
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
| `/sai-deep-review` (command) | [commands/sai-deep-review.md](../commands/sai-deep-review.md) |
| Review segment, audit cycle, implement segment | [review-segment](review-segment.md) · [audit-cycle](audit-cycle.md) · [implement-segment](implement-segment.md) |
| `/sai-build` coordinator (build state, expert stage, final verification) | [coordinators/sai-build.md](sai-build.md) |
| Audit workers | [sai-5-security-worker](../workers/sai-5-security-worker.md) · [sai-6-performance-worker](../workers/sai-6-performance-worker.md) · [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) |
| `sai-expert-worker`, `sai-3-green-worker` | [expert](../workers/sai-expert-worker.md) · [sai-3-green-worker](../workers/sai-3-green-worker.md) |

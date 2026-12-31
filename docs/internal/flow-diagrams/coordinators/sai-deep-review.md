# `/sai-deep-review` coordinator

| | |
|---|---|
| Kind | Coordinator card, followed in the main session of `/sai-deep-review` |
| Size | Always loaded: 83.3k; with every on-demand file: 302.0k. |
| Card | `sai/commands/deep-review/coordinator.md` |
| Segments | [review segment](review-segment.md) · [audit cycle](audit-cycle.md) × the activated audits · [implement segment](implement-segment.md) as the fix segment |
| Borrowed from `/sai-build` | [`/sai-build` coordinator](sai-build.md): `expert-checkpoint.md` § Expert stage with its product and attribution (no review stage), § Final verification and final commit |
| State machine | `implement-run@1`, session key `implement-{name}`, `build_owner` `deep-review`; closed at the completed Close |
| Command page | [commands/sai-deep-review.md](../commands/sai-deep-review.md) (wrapper, Start round) |

## Role

Chains seven segments in one session: review, triage, parallel audits,
Assessment pass, fix segment, expert stage, decision records and final commit.
Every commit goes through `plan-git.js` on the run's build directory: each
segment's commit is a `checkpoint` temporary commit that advances `build_head`,
and `finalize` squashes them all from `build_base`. The run is done when
`finalize` made the final commit (or answered `empty`), `build_reset` was
emitted, and the Close ended with `Deep review done.`.

## 1. Segments

**Prompts:** Always loaded: 29.5k; with every on-demand file: 81.6k.

```mermaid
flowchart TD
    subgraph SEG["coordinator.md (25.5k) › § Segments"]
        G1[["🔗 1. Review segment<br/>review/coordinator.md (4.1k): review.md"]]
        G1 -->|"outcome: no-changes"| CLOSE
        G1 --> G2[["🔗 2. Triage (section 2)"]]
        G2 --> G3[["🔗 3. Audits, in parallel (section 2)"]]
        G3 --> G4[["🔗 4. Assessment pass (section 3)"]]
        G4 -->|"no open fixable finding"| G7
        G4 --> G5[["🔗 5. Implement segment as the fix segment<br/>implement/coordinator.md (52.1k), Composition reports"]]
        G5 --> G6[["🔗 6. Expert stage (section 4)"]]
        G6 --> G7[["🔗 7. Decision records and final verification (section 4)"]]
        G7 --> CLOSE["§ Close<br/>one report · Deep review done."]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class G5 lazy
```

A segment starts only when the previous one completed. Segment 1 or 5 ending
blocked, stopped, or with a failed precondition ends the run with no closing
line; under `--unattended` an escalation takes the stop path and keeps the
temporary commits. Each segment's own closing line is replaced by the Close.

> **Links:** [review segment](review-segment.md) ·
> [implement segment](implement-segment.md) ·
> [section 2](#2-triage-and-audits) · [section 3](#3-assessment-pass) ·
> [section 4](#4-fix-expert-stage-and-final-commit)

## 2. Triage and audits

**Prompts:** Always loaded: 25.5k; with every on-demand file: 30.1k.

```mermaid
flowchart TD
    subgraph TR["coordinator.md (25.5k) › § Triage"]
        T1>"lint.js review-report review.md --json<br/>surface_touched: security, performance, accessibility"]
        T1 --> T2{"Yes / No / illegible"}
        T2 -->|"Yes and selected at Start"| ACT["Activated, fixed order:<br/>security → performance → accessibility"]
        T2 -->|"illegible"| WARN["Warning line, audit does not run"]
        T1 -->|"review.md missing, none legible"| EC["¶ Error close (end, no closing line)"]
    end
    ACT --> URL
    subgraph AU["coordinator.md (25.5k) › § Audits"]
        URL(["¶ Accessibility URL<br/>url_pending, not --unattended"])
        URL --> PC["🔗 audit/coordinator.md (4.6k), loaded on demand<br/>§ Parallel cycles · one binding per audit ·<br/>all creations in one same-turn batch"]
        PC --> WK["🔗 sai-5-security-worker · sai-6-performance-worker ·<br/>sai-7-accessibility-worker run in parallel"]
        WK --> SER["Coordinator serializes: receive, sai-state emit,<br/>verify, commit, in the fixed order"]
        SER --> TC[("checkpoint {audit} · emit build_head")]
        WK -.->|"needs_input"| DIFF["¶ Questions<br/>answer from artifacts, ask only that audit,<br/>--unattended: best reading as assumption"]
        WK -.->|"failed / budget exhausted"| FAIL["Audit recorded failed, others finish"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class PC lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class WK,DIFF subagent
```

> **Links:** [audit cycle](audit-cycle.md) ·
> [sai-5-security-worker](../workers/sai-5-security-worker.md) ·
> [sai-6-performance-worker](../workers/sai-6-performance-worker.md) ·
> [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md)

## 3. Assessment pass

**Prompts:** Always loaded: 35.4k; with every on-demand file: 35.4k.

The reports of the run are `review.md` plus each audit that completed (or whose
report a rerun reused). `finding-marks.js` reads their finding states and checks
the Assessment marks.

```mermaid
flowchart TD
    subgraph FX["coordinator.md (25.5k) › § Fixing"]
        LS>"finding-marks.js list --report … --json<br/>counts.fixable = 0 → final commit"]
        LS --> ST>"¶ Startable check<br/>file-manifest.js startable --json --cwd <project-root>"]
        ST -->|"ok: false"| CL["🔗 Final commit only (section 4)<br/>Close prints the tool's message"]
    end
    ST -->|"ok: true"| ANS
    subgraph AP["coordinator.md (25.5k) › § Fixing › § Assessment pass"]
        ANS{"Applied expert answer"}
        ANS -->|no| SELF["¶ Under no<br/>coordinator judges each unmarked fixable finding"]
        ANS -->|"auto / ask"| E1>"1. plan-git.js snapshot --preserve-file assessment-reports.txt"]
        E1 --> E2["🔗 2. create sai-expert-worker (expert.md (10.0k) § Worker pass)<br/>Mode: assessment, Product = Allowed write paths = the reports"]
        E2 --> E3>"3. finding-marks.js verify --repair<br/>only the marks the expert's findings name"]
        E3 --> E4(["4. Under ask: keep / lift all / name identifiers"])
        E4 --> E5>"5. plan-git.js scope · undo unknown paths"]
        E5 --> E6["6. violations and undone paths = expert obstacles"]
        SELF --> COM
        E6 --> COM["¶ Commits<br/>checkpoint assessment per marked report"]
        COM --> NX{"¶ Next<br/>finding-marks.js list: counts.open > 0?"}
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class E2 subagent
```

- Why `verify` and the `ask` edits come before `scope`: `checkpoint` refuses a
  report whose content changed after `scope` accepted it.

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

**Prompts:** Always loaded: 61.3k; with every on-demand file: 118.4k.

```mermaid
flowchart TD
    subgraph FS["coordinator.md (25.5k) › § Fixing › § Fix segment"]
        F1["🔗 implement/coordinator.md (52.1k), loaded on demand<br/>build-open fix with held generation and scoped reports"]
        F1 --> F2["Implement takes the opening verdict, Composition reports,<br/>and the resolved parent_branch · FIXED marks · ratings block ·<br/>step commits through plan-git.js --build-dir"]
    end
    F2 -->|fix completed| XS
    subgraph EX["coordinator.md (25.5k) › § Expert stage"]
        XS{"Applied answer"}
        XS -->|no| SK[("expert_checkpoint skipped")]
        XS -->|"auto / ask"| XR["🔗 build/expert-checkpoint.md (17.4k), loaded on demand<br/>§ Diff and paths · § Workers · § Expert stage · § Expert procedures<br/>expert vs the kept sai-3-green-worker · no review stage"]
        XR --> XD[("checkpoint expert stage · expert_checkpoint done<br/>empty product → skipped")]
    end
    SK & XD --> D1
    subgraph DF["coordinator.md (25.5k) › § Decision records and final commit"]
        D1["1. Decision records (only when segment 5 ran)<br/>decision-record-creation.md (5.1k), loaded on demand · checkpoint"]
        D1 --> D2["🔗 2. Final verification and final commit<br/>build/coordinator.md (18.4k), loaded on demand<br/>§ Final verification and final commit · final-paths.txt<br/>full suite only if production changed (E9)"]
        D2 --> D3[("plan-git.js finalize · emit build_reset")]
    end
    REJECT["No fix segment ran"] --> D4>"plan-git.js finalize --paths-file final-paths.txt<br/>(reports and the root SAI_LEARNINGS.md when pending, no verification)"]
    D4 --> D3
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class XR,D2 subagent
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class F1,D1 lazy
```

`final-paths.txt` in the build directory lists every report of the run (with its
marks and the ratings block) plus the correction paths, so the candidate
snapshot and `finalize` see the same tree.

> **Links:** [implement segment](implement-segment.md) ·
> [`/sai-build` coordinator](sai-build.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md)

## 5. Re-entry

**Prompts:** Always loaded: 25.5k; with every on-demand file: 25.5k.

```mermaid
flowchart TD
    subgraph RE["coordinator.md (25.5k) › § Re-entry"]
        R1["1. Answer and base<br/>reused (implement-inspect, build-open)"]
        R1 --> R2{"2. Review<br/>lint.js review-report: legible?"}
        R2 -->|yes| R3["reuse it, no review"]
        R2 -->|no| R4["review runs again"]
        R3 & R4 --> R5["3. Audits<br/>an activated audit with a report keeps it"]
        R5 --> R6["4. Assessment<br/>only findings with no EXCLUDED or FIXED mark"]
        R6 --> R7["5. Fix segment and expert stage<br/>implement § Resuming · checkpoint recorded → skip"]
    end
```

A rerun trusts a legible `review.md`; deleting it forces a fresh review.

> **Links:** none beyond this page.

## Load tree

Root: `sai/commands/deep-review/coordinator.md`, installed as `sai/commands/deep-review/coordinator.md`. Always loaded: 83.3k; with every on-demand file: 302.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 45 nodes, 33 conditional, 4 skills, 0 unresolved, 302.0k chars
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
    N0["commands/deep-review/coordinator.md (25.5k)<br/>deep-review card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N6["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N7["policies/tool-source.md (1.6k)"]
        N8["policies/finding-state.md (3.4k)<br/>open, fixed, excluded findings"]
        N9["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N10["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N11["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N12["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N13["🔗 commands/review/coordinator.md (4.1k)<br/>review segment"]
        N14["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N15["🔗 orchestration/workers/bindings/review-worker.md (1.8k)<br/>binding: creates sai-4-review-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N16["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N17["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N18["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N19["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N20["🔗 commands/audit/coordinator.md (4.6k)<br/>audit cycle"]
        N21["🔗 commands/implement/coordinator.md (52.1k)<br/>implement segment"]
        N22["🔗 budget-executor skill"]
        N23["🔗 budget-explorer skill"]
        N24["policies/test-execution.md (16.8k)<br/>choose, run, classify tests"]
        N25["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N26["policies/incremental-review.md (4.5k)<br/>review passes and deltas"]
        N27["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N28["policies/context-rotation.md (3.9k)"]
        N29["🔗 orchestration/workers/bindings/green-worker.md (1.8k)<br/>binding: creates sai-3-green-worker"]
        N30["commands/implement/proof.md (3.5k)<br/>worker test runs with execution proof"]
        N31["🔗 orchestration/workers/bindings/red-worker.md (1.8k)<br/>binding: creates sai-3-red-worker"]
        N32["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N33["policies/sai-learnings-format.md (6.9k)<br/>SAI_LEARNINGS.md format"]
        N34["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N35["🔗 commands/build/expert-checkpoint.md (17.4k)<br/>expert and review stages"]
        N36["🔗 commands/build/coordinator.md (18.4k)<br/>build card"]
        N37["policies/unattended-run.md (4.3k)"]
        N38["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N39["policies/question-rounds.md (2.4k)"]
        N40["policies/question-context.md (2.0k)<br/>question shape"]
        N41["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N42["commands/build/archive.md (5.2k)"]
        N43["policies/foreign-index-preservation.md (2.9k)<br/>keep foreign staged entries"]
        N44["commands/archive/archive-commit-gate.instructions.md (3.3k)<br/>post-archive commit gate"]
        N45["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N46["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
        N47["🔗 commands/build/publication.md (5.3k)<br/>PR publication"]
        N48["policies/implementation-closing-report.md (5.3k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N5 --> N6
    N5 --> N7
    N0 --> N8
    N0 --> N9
    N9 --> N10
    N0 --> N11
    N0 --> N12
    N0 --> N13
    N13 --> N14
    N13 --> N15
    N0 -.->|"verified ownership conflict"| N16
    N0 -.->|"expert question pending, or an expert pass"| N17
    N17 --> N18
    N18 -.->|"route query answers opencode"| N19
    N0 -.->|"triage activates an audit"| N20
    N0 -.->|"startable plan and findings left to fix"| N21
    N21 --> N22
    N21 --> N23
    N21 --> N24
    N24 -.->|"before reading a tool result"| N25
    N21 --> N26
    N21 --> N27
    N21 --> N28
    N21 --> N29
    N21 -.->|"first worker run of a step's tests"| N30
    N21 -.->|"a step first needs a test written or corrected"| N31
    N21 -.->|"Close 1, audit finding fixed"| N32
    N21 -.->|"Close 2, a deviation qualifies"| N33
    N21 -.->|"Close 3, invoked directly"| N34
    N0 -.->|"applied auto or ask after the fix segment"| N35
    N0 -.->|"final verification, segment 5 ran"| N36
    N36 -.->|"on demand"| N37
    N36 -.->|"when publication choice or target needs it"| N38
    N36 -.->|"on demand"| N39
    N36 -.->|"on demand"| N40
    N36 -.->|"after the final commit"| N41
    N36 -.->|"on demand"| N42
    N42 -.->|"on demand"| N43
    N42 -.->|"on demand"| N44
    N42 -.->|"on demand"| N45
    N42 -.->|"on demand"| N46
    N36 -.->|"answer yes or draft, build completed"| N47
    N36 -.->|"on demand"| N48
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42,N43,N44,N45,N46,N47,N48 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [audit-cycle](audit-cycle.md) ·
> [implement-segment](implement-segment.md) ·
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
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-deep-review` (command) | [commands/sai-deep-review.md](../commands/sai-deep-review.md) |
| Review segment, audit cycle, implement segment | [review-segment](review-segment.md) · [audit-cycle](audit-cycle.md) · [implement-segment](implement-segment.md) |
| `/sai-build` coordinator (build state, expert stage, final verification) | [coordinators/sai-build.md](sai-build.md) |
| Audit workers | [sai-5-security-worker](../workers/sai-5-security-worker.md) · [sai-6-performance-worker](../workers/sai-6-performance-worker.md) · [sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md) |
| `sai-expert-worker`, `sai-3-green-worker` | [expert](../workers/sai-expert-worker.md) · [sai-3-green-worker](../workers/sai-3-green-worker.md) |

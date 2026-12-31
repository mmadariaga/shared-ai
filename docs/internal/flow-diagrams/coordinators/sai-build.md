# `/sai-build` coordinator

| | |
|---|---|
| Kind | Coordinator card, followed in the main session of `/sai-build` |
| Size | Always loaded: 38.0k; with every on-demand file: 267.8k. |
| Card | `sai/commands/build/coordinator.md` |
| Satellites | `expert-checkpoint.md` (expert and review stages), `publication.md` ([build publication](../shared/build-publication.md)) |
| Segment | [implement segment](implement-segment.md) |
| State machine | `implement-run@1`, session key `implement-{name}`, kept open across the segment and closed at § Close |
| Command page | [commands/sai-build.md](../commands/sai-build.md) (wrapper, start, questions) |
| Also used by | [`/sai-deep-review` coordinator](sai-deep-review.md): the expert stage of `expert-checkpoint.md` |

## Role

Chains one build run in a single session. It owns the answers (publication,
expert agent), the build state that survives a stopped run, the expert and review
stages, the decision records, the final verification, the squash into one local
commit, the telemetry, and the publication. The implement segment does the
step-by-step work and hands its GREEN worker over when the stages run.

## 1. Build state

**Prompts:** Always loaded: 18.4k; with every on-demand file: 18.4k.

The build state lives in `implement-run@1` beside the segment's own run, and its
fields survive a fresh start of that run: `build_base`, `build_head`,
`build_dir`, `build_owner`, `expert_checkpoint` (`expert`, `review`, `done`,
`skipped`), `code_owner` (`implementer` after an expert failure). Every commit of the run goes through `plan-git.js --build-dir`,
whose records live in the build directory.

The accepted `invocation.js build` verdict comes first, and a refusal never
reaches these steps. The ownership check then precedes the
[start questions](../commands/sai-build.md#2-questions-before-the-first-worker).
`implement-inspect` classifies continuity and resolves answer sources before any
ordinary mutation. A missing build directory alone does not invalidate a retry.

```mermaid
flowchart TD
    subgraph BS["coordinator.md (18.4k) › § Build state"]
        IN[["§ Ownership and continuity<br/>Opening follows the answer round"]]
        IN --> OPEN>"build-open restores swaps, opens or recovers both baselines,<br/>and persists the answers with the run"]
        OPEN -->|"start-over"| NOTE["Keep unsquashed temporary commits for the report"]
        OPEN -->|"new or retry"| ANS["build-open rewrites answers.txt<br/>with this invocation's flag replacements"]
        NOTE --> ANS
        ANS --> GIT>"¶ Git<br/>plan-git.js baseline --base base_sha (existing after segment 1)"]
        GIT --> SEG["Segment 1 runs"]
        SEG --> BC[("¶ Build commit<br/>emit build_head = HEAD")]
        BC -.-> FST["¶ Full-suite evidence<br/>snapshot token → full-suite-snapshot.txt after each green full suite"]
    end
```

> **Links:** [section 2](#2-segments-and-stages) (where segment 1 runs) ·
> [`/sai-build` Start questions](../commands/sai-build.md#2-questions-before-the-first-worker)

## 2. Segments and stages

**Prompts:** Always loaded: 18.4k; with every on-demand file: 87.9k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (18.4k) › § Segments"]
        S1[["🔗 1. Implement segment<br/>implement/coordinator.md (52.1k)<br/>conditional load · build-open before implementation"]]
        S1 -->|"failed / stopped / blocked"| ENDB["status: stopped, cause, overrides and warnings · Next step: recovery"]
        S1 -->|completed| S2{"2. Expert stage and review stage<br/>every answer; its skip rules decide the stages"}
    end
    S2 -.->|"auto / ask, checkpoint absent, review or expert"| XS
    S2 -.->|"every answer: review stage"| RS
    subgraph EXP["build/expert-checkpoint.md (17.4k)"]
        XS[["🔗 § Expert stage (section 3)"]] --> RS[["🔗 § Review stage (section 3)"]]
    end
    RS --> DR
    subgraph DRS["coordinator.md (18.4k)"]
        DR>"§ Decision records<br/>from the deviations of segment 1 and the stages ·<br/>plan-git.js checkpoint · emit build_head"]
    end
    DR --> FV[["🔗 § Final verification and final commit (section 4)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class S1,DR lazy
    style EXP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

The segment card is fetched only when the accepted verdict, the ownership
check, and the answers let implementation proceed. Segment 1 disposes its
workers when it ends, except the GREEN worker, which it hands over as the
**build worker** under every answer. The review coordinator and its
`review.md` never run in `/sai-build`: the review stage dispatches the review
worker directly, in patch mode, and runs under every answer.

> **Links:** [implement segment](implement-segment.md) ·
> [section 3](#3-expert-and-review-stages) · [section 4](#4-final-verification-and-close)

## 3. Expert and review stages

**Prompts:** Always loaded: 0.0k; with every on-demand file: 29.6k.

`expert-checkpoint.md` runs under every answer; its expert stage runs only under
`auto` or `ask`, and its skip rules read the recorded `expert_checkpoint`
(`done` and `skipped` skip both stages, `expert` skips the expert stage, and
`review` skips both under `no` and runs both again under `auto` or `ask`). The **product** is fixed
when the stages open: the build's committed paths from `base_sha` to
`build_head`, minus the baseline-dirty paths, `openspec/`, `SAI_LEARNINGS.md`,
and the plan's test paths. It is the write surface of the code owner and of the
review worker. The review stage reads the whole build from `base_sha`; no base
is recorded. The **code owner** is the expert, or the implementer under `no` and
after an expert failure (`code_owner`).
**¶ Attribution** wraps every pass in `plan-git.js snapshot` (preserving the
product's pre-stage content) and `scope`: a declared new file beside a product
file joins the product (never on a turn of the implementer), a claimed change
outside the product goes back to the code owner, an unclaimed one is left in place, uncommitted, and reported
(the final commit still carries the root `SAI_LEARNINGS.md`).

```mermaid
flowchart TD
    subgraph DP["expert-checkpoint.md (17.4k) › § Diff and paths"]
        P0["¶ Product<br/>product.txt when absent"]
        P0 --> P1{"¶ Empty product?"}
    end
    P1 -->|"yes: expert_checkpoint skipped,<br/>dispose the kept build worker"| SKIP["No stage, no worker"]
    P1 -->|"answer auto / ask, no checkpoint or review"| X1
    P1 -->|"no without a checkpoint, or expert checkpoint"| V1
    P1 -->|"done, skipped, or review under no"| SKIP2["Go to the final verification"]
    subgraph XS["expert-checkpoint.md (17.4k) › § Expert stage"]
        X1["1. § Workers creates the expert on first need<br/>(Fetch? expert.md (10.0k) § Worker pass): mode mutations,<br/>Allowed write paths = product + eligible new siblings"]
        X1 --> X2["2. Receive its report (a first invalid one goes back once, expert.md (10.0k))<br/>(stays invalid / missing / failed = failed pass → scope,<br/>restore pre-stage content, no commit, emit code_owner implementer;<br/>restore-uncertain stops)"]
        X2 --> X3>"3. Run the attribution<br/>plan-git.js scope over product.txt"]
        X3 --> X4["🔗 4. Relay one expert-change list<br/>to the build worker (sai-3-green-worker); none kept or no answer →<br/>create one (green-worker binding), relay + hand-over as its creation message"]
        X4 --> X5["5. Continue the expert with the answers<br/>(¶ Feedback round)"]
        X5 --> X6{"6. The pass changed files<br/>and round < 3?"}
        X6 -->|yes| X2
        X6 -->|no| X7(["7. Under ask, a rejection still open after the last round:<br/>§ Decision, native picker, revert only the disputed changes"])
        X7 --> X7B{"Any pass of the stage changed a file?"}
        X7B -->|yes| X8>"8. Temporary commit of expert stage<br/>plan-git.js checkpoint · emit build_head"]
        X7B -->|no| XN["No temporary commit"]
        X8 & XN --> XE[("9. emit expert_checkpoint expert")]
    end
    XE --> V1
    subgraph RS["expert-checkpoint.md (17.4k) › § Review stage"]
        V1["🔗 1. One task message, mode: patch, base base_sha (whole build)<br/>sai-4-review-worker (review-worker binding): its creation message when none is alive"]
        V1 --> V2{"2. Attribution · findings → pending-findings.md<br/>patches reported or edits attributed?"}
        V1 & V3 & V4 -->|"review worker, or implementer as owner, fails for good"| VX["Undo the stage's patches · stop:<br/>no final commit, no publication (E8, E13)"]
        V2 -->|"edits without patches"| V2C["Report-only correction<br/>from the same worker"] --> V3
        V2 -->|none| V7
        V2 -->|yes| V3["3. Relay the patches to the code owner: the expert (¶ Patch answers)<br/>or the implementer (review-patch-list.md (2.2k) § Patch list)"]
        V3 --> V4["4. Retirements → review worker counters →<br/>code owner (¶ Counters), at most 3 rounds"]
        V4 --> V5(["5. Under ask, a dispute still open: § Decision"])
        V5 --> V6>"6. Temporary commit of review stage<br/>plan-git.js checkpoint · emit build_head"]
        V6 --> V7[("7. emit expert_checkpoint review when no expert stage ran, done otherwise")]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class X1,X4,X5,V1,V3,V4 subagent
    style DP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style XS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style RS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

| Loop | Who changes files | Who answers | Rounds | Who wins |
|---|---|---|---|---|
| Expert stage | expert | build worker: `accept` / `reject` | ≤ 3 feedback rounds | expert, unless `ask` reverts |
| Review stage | review worker (patches) | code owner: `accept` / `retire`; review worker: counters | ≤ 3 counter rounds | code owner, unless `ask` reverts |

**§ Workers › ¶ Dispose:** the build worker when the expert stage closes (unless
the implementer is the code owner: then when the final verification ends), the
review worker when the review stage closes, the expert when the final
verification ends.

> **Links:** [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md)

## 4. Final verification and close

**Prompts:** Always loaded: 21.8k; with every on-demand file: 27.1k.

```mermaid
flowchart TD
    subgraph FV["coordinator.md (18.4k) › § Final verification and final commit"]
        F1["1. Final verification (I4)<br/>plan-git.js snapshot --candidate (candidate-mismatch → 3) ·<br/>full suite once (skip on an equal token, E2) ·<br/>openspec validate · check-delta-headers"]
        F1 -->|"fails, code owner expert or implementer"| F2["🔗 2. Code-owner correction on failure<br/>sai-expert-worker or the build worker, ≤ 3 rounds<br/>(¶ Verification failure, failed tests with proof)"]
        F1 -->|"fails under /sai-deep-review with answer no"| F3
        F2 -->|"fix outside the write surface (E11), or the owner fails for good with no successor"| F3
        F1 -->|"candidate-mismatch"| F3
        F2 -->|passes| F4
        F2 -->|"still fails after the last round"| F3["3. Stop on failure (I5)<br/>no squash, temporary commits stay"]
        F1 -->|passes| F4>"4. Final commit (I1)<br/>plan-git.js finalize --base base_sha --snapshot<br/>(adds the root SAI_LEARNINGS.md when pending)"]
        F4 -->|"refused or uncertain"| F3
        F4 -->|"committed, existing or empty"| F4C["emit build_reset"]
    end
    F4C --> CT
    subgraph CL["coordinator.md (18.4k) › § Close"]
        CT["¶ Telemetry<br/>--command sai-build"] --> PB{"🔗 ¶ Publication<br/>publication-answer.md (3.4k) § Hold the authorization<br/>pending: pending-findings.md"}
        PB -.->|authorized| PUB[["🔗 build/publication.md (5.3k)<br/>publish_pr_as_draft false (yes) / true (draft)"]]
        PB -->|no| SS
        PUB --> SS["¶ Session<br/>close implement-{name} · remove the build directory"]
        SS --> REP["status: state, overrides and stage warnings · Next step: decision, archive hint and final state-action sentence"]
    end
    F3 --> STOPR["🔗 Stopped report: retry /sai-build {name}<br/>(under no: fix it, or --expert auto)"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CT,PUB lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class F1,F2 subagent
```

The archive hint is `/sai-archive {name} (--unattended)` only when the publication
step reports the branch pushed; otherwise `/sai-archive {name} --push no (--unattended)`. The one command ends in the inert `(--unattended)` marker: the pushed form pushes unless `archive.pushAfterRun` is `no` or the branch has no upstream and is not a change branch, the `--push no` form stays local, and neither changes a request.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [build publication](../shared/build-publication.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [`/sai-build`](../commands/sai-build.md) (stopped retry)

## Load tree

Root: `sai/commands/build/coordinator.md`, installed as `sai/commands/build/coordinator.md`. Always loaded: 38.0k; with every on-demand file: 267.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 42 nodes, 40 conditional, 4 skills, 0 unresolved, 267.9k chars
sai/commands/build/coordinator.md  (18.4k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/tool-resolution.md  (7.8k)
    sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/tool-source.md  (1.6k)
  sai/policies/chat-language.md  (3.1k)
  ? sai/policies/tool-results.md  (3.2k)
  ? sai/policies/unattended-run.md  (4.3k)
  ? sai/policies/implement-ownership.md  (1.1k)
    ? [skill] safe-operations
  ? sai/policies/publication-answer.md  (3.4k)
  ? sai/policies/expert.md  (10.0k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
      ? sai/policies/subagent-coordinator.md  (10.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
  ? sai/policies/question-rounds.md  (2.4k)
  ? sai/policies/question-context.md  (2.0k)
  ? sai/policies/remember.md  (2.8k)
    ? [skill] token-efficient-languages
  ? sai/commands/implement/coordinator.md  (52.1k)
    ? [skill] budget-executor
    ? [skill] budget-explorer
    ? sai/policies/obstacle-escalation.md  (6.4k)
    ? sai/policies/test-execution.md  (16.8k)
    ? sai/policies/finding-state.md  (3.4k)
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
    ? sai/orchestration/workers/bindings/review-worker.md  (1.8k)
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
    N0["commands/build/coordinator.md (18.4k)<br/>build card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/tool-source.md (1.6k)"]
        N5["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N6["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N7["policies/unattended-run.md (4.3k)"]
        N8["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N9["🔗 safe-operations skill"]
        N10["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N11["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N12["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N13["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N14["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N15["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N16["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N17["policies/question-rounds.md (2.4k)"]
        N18["policies/question-context.md (2.0k)<br/>question shape"]
        N19["policies/remember.md (2.8k)<br/>standing session rules"]
        N20["🔗 token-efficient-languages skill"]
        N21["🔗 commands/implement/coordinator.md (52.1k)<br/>implement segment"]
        N22["🔗 budget-executor skill"]
        N23["🔗 budget-explorer skill"]
        N24["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N25["policies/test-execution.md (16.8k)<br/>choose, run, classify tests"]
        N26["policies/finding-state.md (3.4k)<br/>open, fixed, excluded findings"]
        N27["policies/incremental-review.md (4.5k)<br/>review passes and deltas"]
        N28["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N29["policies/context-rotation.md (3.9k)"]
        N30["🔗 orchestration/workers/bindings/green-worker.md (1.8k)<br/>binding: creates sai-3-green-worker"]
        N31["commands/implement/proof.md (3.5k)<br/>worker test runs with execution proof"]
        N32["🔗 orchestration/workers/bindings/red-worker.md (1.8k)<br/>binding: creates sai-3-red-worker"]
        N33["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N34["policies/sai-learnings-format.md (6.9k)<br/>SAI_LEARNINGS.md format"]
        N35["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N36["commands/build/expert-checkpoint.md (17.4k)<br/>expert and review stages"]
        N37["🔗 orchestration/workers/bindings/review-worker.md (1.8k)<br/>binding: creates sai-4-review-worker"]
        N38["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N39["commands/build/archive.md (5.2k)"]
        N40["policies/foreign-index-preservation.md (2.9k)<br/>keep foreign staged entries"]
        N41["commands/archive/archive-commit-gate.instructions.md (3.3k)<br/>post-archive commit gate"]
        N42["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N43["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
        N44["🔗 commands/build/publication.md (5.3k)<br/>PR publication"]
        N45["policies/implementation-closing-report.md (5.3k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N0 --> N5
    N0 -.->|"before reading a tool result"| N6
    N0 -.->|"on demand"| N7
    N0 -.->|"verified ownership conflict"| N8
    N8 -.->|"on demand"| N9
    N0 -.->|"when publication choice or target needs it"| N10
    N0 -.->|"expert agent answer"| N11
    N11 --> N12
    N12 --> N13
    N13 -.->|"progress report to a step machine"| N14
    N14 --> N15
    N12 -.->|"route query answers opencode"| N16
    N0 -.->|"on demand"| N17
    N0 -.->|"on demand"| N18
    N0 -.->|"on demand"| N19
    N19 --> N20
    N0 -.->|"accepted verdict, ownership and answers"| N21
    N21 --> N22
    N21 --> N23
    N21 --> N24
    N21 --> N25
    N21 --> N26
    N21 --> N27
    N21 --> N28
    N21 --> N29
    N21 --> N30
    N21 -.->|"first worker run of a step's tests"| N31
    N21 -.->|"a step first needs a test written or corrected"| N32
    N21 -.->|"Close 1, audit finding fixed"| N33
    N21 -.->|"Close 2, a deviation qualifies"| N34
    N21 -.->|"Close 3, invoked directly"| N35
    N0 -.->|"every answer, stages not handled"| N36
    N36 -.->|"review stage"| N37
    N0 -.->|"after the final commit"| N38
    N0 -.->|"on demand"| N39
    N39 -.->|"on demand"| N40
    N39 -.->|"on demand"| N41
    N39 -.->|"on demand"| N42
    N39 -.->|"on demand"| N43
    N0 -.->|"answer yes or draft, build completed"| N44
    N0 -.->|"on demand"| N45
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N6,N7,N8,N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42,N43,N44,N45 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](implement-segment.md) ·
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
| `/sai-build` (command) | [commands/sai-build.md](../commands/sai-build.md) |
| Implement segment | [coordinators/implement-segment.md](implement-segment.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `sai-3-green-worker` (build worker), `sai-4-review-worker` | [sai-3-green-worker](../workers/sai-3-green-worker.md) · [sai-4-review-worker](../workers/sai-4-review-worker.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| Build publication | [shared/build-publication.md](../shared/build-publication.md) |
| Publication answer | [shared/publication-answer.md](../shared/publication-answer.md) |
| safe-operations | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-deep-review` coordinator (shares the build state, the expert stage, and the final verification) | [coordinators/sai-deep-review.md](sai-deep-review.md) |

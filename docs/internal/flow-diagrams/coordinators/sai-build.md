# `/sai-build` coordinator

| | |
|---|---|
| Kind | Coordinator card, followed in the main session of `/sai-build` |
| Size | Always loaded: 165.0k; with every on-demand file: 271.2k. |
| Card | `sai/commands/build/coordinator.md` |
| Satellites | `expert-checkpoint.md` (expert and review stages), `publication.md` ([build publication](../shared/build-publication.md)) |
| Segment | [implement segment](implement-segment.md) |
| State machine | `implement-run@1`, session key `implement-{name}`, kept open across the segment and closed at § Close |
| Command page | [commands/sai-build.md](../commands/sai-build.md) (wrapper, start, questions) |
| Also used by | [`/sai-deep-review` coordinator](sai-deep-review.md): § Build state (`build_owner` `deep-review`) and the expert stage of `expert-checkpoint.md` |

## Role

Chains one build run in a single session. It owns the answers (publication,
expert agent), the build state that survives a stopped run, the two expert
stages, the decision records, the final verification, the squash into one local
commit, the telemetry, and the publication. The implement segment does the
step-by-step work and hands its GREEN worker over when the stages run.

## 1. Build state

**Prompts:** Always loaded: 16.7k; with every on-demand file: 16.7k.

The build state lives in `implement-run@1` beside the segment's own run, and its
fields survive a fresh start of that run: `build_base`, `build_head`,
`build_dir`, `build_owner`, `expert_checkpoint`.

The ownership check precedes the [start questions](../commands/sai-build.md#2-questions-before-the-first-worker).
Build uses the [publication answer](../shared/publication-answer.md) policy and
the expert policy's answer rules at that point. Discarded state cannot supply
either answer.

```mermaid
flowchart TD
    subgraph BS["coordinator.md (16.7k) › § Build state"]
        R[("1. Read<br/>between segment Start 4 and 5")]
        R --> OWN{"build_owner = deep-review?"}
        OWN -->|yes| DQ(["Discard and start / Stop"])
        DQ -->|"stop, cancelled, cannot ask"| DSTOP["🔗 Cannot start /sai-build: an interrupted /sai-deep-review … (end, nothing written)"]
        DQ -->|discard| RSW>"test-select.js restore each swap record"]
        RSW -->|failed| RFAIL["End, naming the record"]
        RSW --> RST[("close stopped (only when running or escalated) ·<br/>build_reset · status again (new read) ·<br/>temp-root.js remove old dirs")]
        OWN -->|no| BASE{"build_base recorded?"}
        RST --> NEW
        BASE -->|no| NEW>"2. New build<br/>base_sha = HEAD · temp-root.js mkdtemp ·<br/>baseline-dirty.txt · emit build_base, build_dir, build_owner"]
        BASE -->|yes| RETRY{"3. Retry<br/>base still an ancestor of HEAD?<br/>checkpoint done and HEAD = build_head?"}
        RETRY -->|yes| DIRG{"build_dir gone?"}
        DIRG -->|yes| NDIR["New build directory + baseline-dirty.txt · emit build_dir"]
        DIRG -->|no| CONT["Continue from the last temporary commit"]
        NDIR --> CONT
        RETRY -->|no| RSET[("emit build_reset (closing report names<br/>the unsquashed temporary commits)")]
        RSET --> NEW
        NEW & CONT --> SEG["Segment 1 runs"]
        SEG --> BC[("4. Build commit<br/>emit build_head = HEAD")]
        BC -.-> FST["5. Full-suite tree<br/>full-suite-tree.txt after each green full suite"]
    end
```

> **Links:** [section 2](#2-segments-and-stages) (where segment 1 runs) ·
> [`/sai-build`](../commands/sai-build.md) ·
> [`/sai-deep-review`](../commands/sai-deep-review.md) (owner of an interrupted build state)

## 2. Segments and stages

**Prompts:** Always loaded: 68.8k; with every on-demand file: 78.5k.

```mermaid
flowchart TD
    subgraph SEGS["coordinator.md (16.7k) › § Segments"]
        S1[["🔗 1. Implement segment<br/>implement/coordinator.md (52.0k)<br/>with --expert no"]]
        S1 -->|"failed / stopped / blocked"| ENDB["Print its report, no closing line"]
        S1 -->|completed| S2{"2. Expert stage and review stage<br/>answer auto / ask, no checkpoint?"}
    end
    S2 -.->|yes| XS
    subgraph EXP["build/expert-checkpoint.md (9.7k)"]
        XS[["🔗 § Expert stage (section 3)"]] --> RS[["🔗 § Review stage (section 3)"]]
    end
    S2 -->|no| DR
    RS --> DR
    subgraph DRS["coordinator.md (16.7k)"]
        DR["§ Decision records<br/>from the deviations of segment 1 and the stages"]
    end
    DR --> FV[["🔗 § Final verification and final commit (section 4)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DR lazy
    style EXP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

Segment 1 disposes its workers when it ends, except the GREEN worker, which it
hands over as the **build worker** when the answer is `auto` or `ask`. The expert pass
coordinator and its `review.md` never run in `/sai-build`: the review stage
dispatches the review worker directly, in patch mode.

> **Links:** [implement segment](implement-segment.md) ·
> [section 3](#3-expert-and-review-stages) · [section 4](#4-final-verification-and-close)

## 3. Expert and review stages

**Prompts:** Always loaded: 0.0k; with every on-demand file: 9.7k.

`expert-checkpoint.md` runs only when the answer is `auto` or `ask` and no
`expert_checkpoint` is recorded. The **product** is the build's changed
paths against `base_sha`, minus the baseline-dirty paths, `openspec/`,
`SAI_LEARNINGS.md`, and the plan's test paths: it is the write surface of the
expert and of the review worker.

```mermaid
flowchart TD
    subgraph XS["expert-checkpoint.md (9.7k) › § Expert stage"]
        X1["🔗 1. Create the expert<br/>sai-expert-worker, mode mutations,<br/>Product = Allowed write paths"]
        X1 --> X2["2. Receive its report<br/>(missing or invalid → bring the product back, no commit)"]
        X2 --> X3["3. Out-of-product check"]
        X3 --> X4["🔗 4. Relay one expert-change list<br/>to the build worker (sai-3-green-worker)"]
        X4 --> X5["5. Continue the expert with the answers<br/>(¶ Feedback round)"]
        X5 --> X6{"6. The pass changed files<br/>and round < 3?"}
        X6 -->|yes| X2
        X6 -->|no| X7(["7. Under ask, a rejection still open: § Decision<br/>keep or revert"])
        X7 --> X7B{"Any pass of the stage changed a file?"}
        X7B -->|yes| X8["8. Temporary commit of expert stage<br/>emit build_head"]
        X7B -->|no| XN["No temporary commit"]
    end
    X8 & XN --> V1
    subgraph RS["expert-checkpoint.md (9.7k) › § Review stage"]
        V1["🔗 1. One task message, mode: patch<br/>sai-4-review-worker (review-worker binding)"]
        V1 --> V2{"2. Out-of-product check<br/>patches reported?"}
        V2 -->|none| V7
        V2 -->|yes| V3["3. Relay the patches to the expert<br/>(¶ Patch answers: accept / retire)"]
        V3 --> V4["4. Retirements → review worker counters →<br/>expert (¶ Counters), at most 3 rounds"]
        V4 --> V5(["5. Under ask, a dispute still open: § Decision"])
        V5 --> V6["6. Temporary commit of review stage<br/>emit build_head"]
        V6 --> V7[("7. emit expert_checkpoint done")]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class X1,X4,X5,V1,V3,V4 subagent
    style XS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style RS stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

| Loop | Who changes files | Who answers | Rounds | Who wins |
|---|---|---|---|---|
| Expert stage | expert | build worker: `accept` / `reject` | ≤ 3 feedback rounds | expert, unless `ask` reverts |
| Review stage | review worker (patches) | expert: `accept` / `retire`; review worker: counters | ≤ 3 counter rounds | expert, unless `ask` reverts |

**§ Workers › ¶ Dispose:** the build worker when the expert stage closes, the
review worker when the review stage closes, the expert when the final
verification ends.

> **Links:** [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md)

## 4. Final verification and close

**Prompts:** Always loaded: 19.8k; with every on-demand file: 25.4k.

```mermaid
flowchart TD
    subgraph FV["coordinator.md (16.7k) › § Final verification and final commit"]
        F1["1. Final verification (I4)<br/>full suite once (skip rule E2) ·<br/>openspec validate · check-delta-headers"]
        F1 -->|"fails, answer auto or ask"| F2["🔗 2. Expert correction on failure<br/>sai-expert-worker, ≤ 3 rounds<br/>(¶ Verification failure)"]
        F1 -->|"fails, answer no (no expert)"| F3
        F2 -->|passes| F4
        F2 -->|"still fails after the last round"| F3["3. Stop on failure (I5)<br/>no squash, temporary commits stay"]
        F1 -->|passes| F4{"4. Final commit (I1)<br/>staged change in the index?"}
        F4 -->|"yes: name the paths"| F3
        F4 -->|no| F4C["reset --soft base_sha → one commit · emit build_reset"]
    end
    F4C --> CT
    subgraph CL["coordinator.md (16.7k) › § Close"]
        CT["¶ Telemetry<br/>--command sai-build"] --> PB{"🔗 ¶ Publication<br/>publication-answer.md (3.0k) § Hold the authorization"}
        PB -.->|authorized| PUB[["🔗 build/publication.md (5.7k)<br/>publish_pr_as_draft false (yes) / true (draft)"]]
        PB -->|no| SS
        PUB --> SS["¶ Session<br/>close implement-{name} · remove the build directory"]
        SS --> REP["Reports · archive hint · Build done."]
    end
    F3 --> STOPR["🔗 Stopped report: retry /sai-build {name}"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class CT,PUB lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class F1,F2 subagent
```

The archive hint is `/sai-archive {name} --push yes` only when the publication
step reports the branch pushed; otherwise `--push no`.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [build publication](../shared/build-publication.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [`/sai-build`](../commands/sai-build.md) (stopped retry)

## Load tree

Root: `sai/commands/build/coordinator.md`, installed as `sai/commands/build/coordinator.md`. Always loaded: 165.0k; with every on-demand file: 271.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 33 nodes, 16 conditional, 4 skills, 0 unresolved, 271.2k chars
sai/commands/build/coordinator.md  (16.7k)
  sai/policies/public-chat.md  (4.4k)
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/finding-state.md  (3.5k)
  sai/policies/chat-language.md  (3.0k)
  sai/commands/implement/coordinator.md  (52.0k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    [skill] budget-executor
    [skill] budget-explorer
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/test-execution.md  (15.3k)
    sai/policies/incremental-review.md  (4.6k)
    sai/policies/stage-machine-steps.md  (3.6k)
      sai/policies/stage-machine.md  (5.9k)
    sai/policies/worker-report-transport.md  (11.7k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.2k)
    sai/policies/artifact-review-contract.md  (5.0k)
    sai/orchestration/workers/bindings/green-worker.md  (2.6k)
      sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/orchestration/workers/bindings/red-worker.md  (2.6k)
    ? sai/policies/inherent-risk.md  (5.2k)
    ? sai/policies/sai-learnings-format.md  (7.9k)
  ? sai/policies/tool-results.md  (3.0k)
  ? sai/policies/publication-answer.md  (3.0k)
  ? sai/policies/expert.md  (10.5k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
      ? sai/policies/opencode-dispatch.md  (6.7k)
  ? sai/commands/build/expert-checkpoint.md  (9.7k)
    ? sai/orchestration/workers/bindings/review-worker.md  (2.6k)
  ? sai/policies/decision-record-creation.md  (5.0k)
  ? sai/policies/change-telemetry.md  (15.0k)
  ? sai/commands/build/publication.md  (5.7k)
```

```mermaid
flowchart LR
    N0["commands/build/coordinator.md (16.7k)<br/>build card"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N2["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N4["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N5["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N6["🔗 commands/implement/coordinator.md (52.0k)<br/>implement segment"]
        N7["policies/remember.md (2.8k)<br/>standing session rules"]
        N8["🔗 token-efficient-languages skill"]
        N9["🔗 safe-operations skill"]
        N10["🔗 budget-executor skill"]
        N11["🔗 budget-explorer skill"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N13["policies/test-execution.md (15.3k)<br/>choose, run, classify tests"]
        N14["policies/incremental-review.md (4.6k)<br/>review passes and deltas"]
        N15["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N16["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N17["policies/worker-report-transport.md (11.7k)<br/>report file + hash transport"]
        N21["policies/artifact-review-contract.md (5.0k)<br/>finding shape"]
        N22["🔗 orchestration/workers/bindings/green-worker.md (2.6k)<br/>binding: creates sai-3-green-worker"]
        N23["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N18["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N19["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N20["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
        N24["🔗 orchestration/workers/bindings/red-worker.md (2.6k)<br/>binding: creates sai-3-red-worker"]
        N25["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N26["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
        N27["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N28["🔗 policies/publication-answer.md (3.0k)<br/>publication choice and target authorization"]
        N29["policies/expert.md (10.5k)<br/>expert checkpoint"]
        N30["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N31["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N32["commands/build/expert-checkpoint.md (9.7k)<br/>expert and review stages"]
        N33["🔗 orchestration/workers/bindings/review-worker.md (2.6k)<br/>binding: creates sai-4-review-worker"]
        N34["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N35["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N36["🔗 commands/build/publication.md (5.7k)<br/>PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N0 --> N6
    N6 --> N7
    N7 --> N8
    N6 --> N9
    N6 --> N10
    N6 --> N11
    N6 --> N12
    N6 --> N13
    N6 --> N14
    N6 --> N15
    N15 --> N16
    N6 --> N17
    N17 -.->|"saving a report as a routed worker"| N18
    N17 -.->|"subagent operation or report receipt"| N19
    N17 -.->|"dispatching a budget agent"| N20
    N6 --> N21
    N6 --> N22
    N22 --> N23
    N6 -.->|"a finding first needs a test"| N24
    N6 -.->|"Close 1, audit finding fixed"| N25
    N6 -.->|"Close 2, a deviation qualifies"| N26
    N0 -.->|"before reading a tool result"| N27
    N0 -.->|"before resolving the publication answer"| N28
    N0 -.->|"expert agent answer"| N29
    N29 --> N30
    N30 -.->|"route query answers opencode"| N31
    N0 -.->|"answer auto or ask, no checkpoint"| N32
    N32 -.->|"review stage"| N33
    N0 -.->|"before the final verification"| N34
    N0 -.->|"after the final commit"| N35
    N0 -.->|"answer yes or draft, build completed"| N36
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N18,N19,N20,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](implement-segment.md) ·
> [build-publication](../shared/build-publication.md) ·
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
| `/sai-build` (command) | [commands/sai-build.md](../commands/sai-build.md) |
| Implement segment | [coordinators/implement-segment.md](implement-segment.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `sai-3-green-worker` (build worker), `sai-4-review-worker` | [sai-3-green-worker](../workers/sai-3-green-worker.md) · [sai-4-review-worker](../workers/sai-4-review-worker.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| Build publication | [shared/build-publication.md](../shared/build-publication.md) |
| Publication answer | [shared/publication-answer.md](../shared/publication-answer.md) |
| `/sai-deep-review` coordinator (shares the build state, the expert stage, and the final verification) | [coordinators/sai-deep-review.md](sai-deep-review.md) |

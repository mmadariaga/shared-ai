# Direct Build - Unattended coordinator

| | |
|---|---|
| Kind | Coordinator card, followed **in the main session** (not a subagent) |
| Size | Always loaded: 166.9k; with every on-demand file: 328.3k. |
| Card | `sai/commands/explore/direct-build-coordinator.md` |
| Satellites | `direct-build-resume.md`, `direct-build-expert-review.md` (same folder) |
| Invoked by | [`/sai-explore`](../commands/sai-explore.md) section 7 (`steps/pipeline-direct-build.md`); also [`/sai-direct-build`](../commands/sai-direct-build.md) as its document provider |
| Input | `--document-file <path>` + `--document-hash <sha256>` from `sai-state block --export` |
| State machine | `direct-build-run@1` (beside `explore-slice@1`, same session id) |

## Role

Turns one crystallized change document into implemented code, backfilled
specs, an archived change, and **one** final local commit, with no human in the
loop. It owns the workers, the checks, every commit (temporary per stage, then a
squash), and the terminal report. Explore keeps `active_change`, the three route
steps (`Build/Implement` → `Backfill` → `Archive`), and `explore-slice@1`.

## 1. Start

**Prompts:** Always loaded: 77.0k; with every on-demand file: 81.6k.

```mermaid
flowchart TD
    subgraph ST["direct-build-coordinator.md (66.6k) › § Start"]
        N{"<b>1.</b> New slice or<br/>intent=resume-direct-build?"}
        N -->|new| INIT["<b>1.</b> Init run state, counters = 0"]
        INIT --> V{"<b>2.</b> Document file matches hash?"}
        V -->|yes| DIRS>"<b>3.</b> report dir + run dir<br/>(temp-root.js mkdtemp) → store start"]
        DIRS --> ER["<b>3b.</b> Resolve expert review answer once"]
        ER --> BIND["<b>4.</b> Binding direct-build-worker.md (10.4k)<br/>ready prompt only"]
        BIND --> RDY{"event: ready?"}
    end
    N -.->|resume| RES
    subgraph RSM["direct-build-resume.md (4.6k) › § Resume"]
        RES["<b>1.</b> Recheck evidence · <b>2.</b> continue retained handles<br/><b>3.</b> deliver reports · <b>4.</b> No-effect check"]
    end
    V -->|no| FM["<b>§ Obstacles</b>: force majeure"]
    RDY -->|no| OBR["<b>§ Obstacles</b>: ordinary obstacle (3 attempts)"]
    RDY -->|yes| S1[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class FM,OBR lazy
    style RSM stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> caller [`/sai-explore`](../commands/sai-explore.md#7-direct-build---unattended-route) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 66.6k; with every on-demand file: 66.6k.

Step numbers and titles are the card's (`## The run`). Each worker role lives
for the whole slice and is continued, never replaced, unless an obstacle forces
a hand-over.

```mermaid
flowchart TD
    subgraph RUN["direct-build-coordinator.md (66.6k) › § The run"]
        S1["🔗 <b>1. Implement</b><br/>backlog-implementation-start → base_sha, slice_snapshot<br/>→ sai-direct-build-worker"]
        S1 --> S2["<b>2. Functional review</b><br/>not run on this route"]
        S2 --> G>"🔗 <b>2b. Suite gate › ¶ Command · ¶ Test set · ¶ Suite run</b><br/>test-select.js via budget-executor"]
        G -->|"none: no test suite"| S3
        G -->|"<b>¶ Green</b>"| S3
        G -->|failures| CLS{"<b>¶ Classification</b><br/>flaky / pre-existing / new?"}
        CLS -->|"all flaky or pre-existing"| S3
        CLS -->|"new, round ≤ 3"| GR["<b>¶ Gate round</b><br/>same implementer, finding list"] --> G
        CLS -->|"after round 3"| STOP["<b>¶ Stop</b><br/>no backfill / archive / commit"]
        S3{"<b>3. Sibling backfill preparation</b><br/>compose: no-specs eligible?"}
        S3 -->|"yes: <b>¶ No-specs route</b>"| NSP["drafts .openspec.yaml + proposal.md"]
        S3 -->|no| BF["🔗 sai-backfill-worker prepares drafts"]
        NSP --> S4N["<b>4. Spec review</b> (no-specs route)<br/>transfer.js verify + schema of the two drafts,<br/>no scenario-preservation"]
        S4N --> S5
        BF --> S4>"<b>4. Spec review</b><br/>transfer.js verify, schema, scenario-preservation,<br/>backfill-draft-validation"]
        S4 --> S5{"<b>5. ADR/DDR pass</b><br/>routing test over Decisions"}
        S5 -->|"adr / ddr"| DR["Same implementer writes records + index"] --> NSQ
        S5 -->|none| NSQ{"No-specs route?"}
        NSQ -->|no| S6["<b>6. Backfill execution</b><br/>backfill writes the validated drafts"]
        NSQ -->|yes| S6N["<b>6. Backfill execution</b><br/>no worker, nothing written: references pass to Step 7"]
        S6 & S6N --> T1["<b>¶ Temporary commits</b>: stage one"]
        T1 --> S6C[["🔗 <b>6c. Expert review</b> (section 3)"]]
        S6C --> T2["<b>¶ Temporary commits</b>: stage two<br/>only if the expert changed files"]
        T2 --> S6D>"<b>6d. Final verification</b><br/>related tests + one full suite"]
        S6D --> S7>"<b>7. Archive preparation</b><br/>archive-plan.js plan"]
        S7 --> S7B{"<b>7b. Prepare-time coverage check</b><br/>uncovered empty?"}
        S7B -->|no| FM2["Obstacle: no execute order"]
        S7B -->|yes| S8["🔗 <b>8. Archive execution</b><br/>sai-archive-worker: sync, move, stage"]
        S8 --> SQ["🔗 <b>¶ Final commit (squash)</b><br/>1. squash_from · 2. foreign index aside · 3. reset --soft base_sha<br/>4. message by archive worker · 5. git commit via budget-executor"]
        SQ --> CF>"<b>¶ Closing footer</b><br/>archive-plan.js footer"]
    end
    CF --> CL
    subgraph CLOSE["direct-build-coordinator.md (66.6k) › § Close"]
        CL["<b>¶ Run state</b>: store close"] --> TEL["<b>¶ Change telemetry</b>"] --> PUB{"<b>¶ Publication</b><br/>set answer = yes?"}
        PUB --> REP["Dispose workers → report:<br/>What you need to know · Next step · Execution details"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class S4,S5,S6C,TEL,PUB lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class GR,S6,S6D,S8,SQ subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class S1,G,BF,DR lazysub
```

Step 1 assigns the linked issue through the
[backlog implementation start](../shared/backlog-implementation-start.md) flow
(the [to-backlog](../skills/to-backlog.md) tool, no skill flow). § Close ›
**Publication** runs the [build publication](../shared/build-publication.md) →
[to-pr](../skills/to-pr.md) § 5 when the set's answer is `yes`.

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) ·
> [budget-executor](../workers/budget-executor.md) · [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [section 3](#3-expert-review-stage-step-6c)

## 3. Expert review stage (Step 6c)

**Prompts:** Always loaded: 0.0k; with every on-demand file: 5.3k.

```mermaid
flowchart TD
    subgraph ER["direct-build-expert-review.md (5.3k)"]
        WS["🔗 <b>§ Worker and scope</b><br/>sai-adversarial-expert-review-worker"] --> FR["<b>1. First review</b><br/>expert corrects code and artifacts from base_sha"]
        FR --> DC{"<b>2. Diff check</b> + <b>¶ Test check</b><br/>within run paths?"}
        DC --> RL["<b>3. Relay</b><br/>expert-change list → same implementer"]
        RL --> NR{"<b>4. Next round</b><br/>rejected changes and round < 3?"}
        NR -->|yes| FR
        NR -->|no| CLS["<b>5. Close</b>"]
        CLS --> ASK(["Under ask: keep or revert the expert's final corrections"])
        ASK --> FV["<b>§ Final verification</b><br/>failures → same expert"]
        FV --> RP["<b>§ Report</b>: findings, corrected_documents"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style ER stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FR subagent
```

> **Links:** [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) (answers the expert-change list)

Route-step mapping for explore:

| Route step | Card steps | Checkpoint emitted |
|---|---|---|
| `Build/Implement` | 1, 2, 2b | `build-implement` |
| `Backfill` | 3, 4, 5, 6, 6c, 6d | `backfill` |
| `Archive` | 7, 7b, 8, final commit | `archive` |

## 4. Workers

**Prompts:** Always loaded: 114.3k; with every on-demand file: 114.3k.

```mermaid
sequenceDiagram
    participant C as coordinator (explore session)<br/>direct-build-coordinator.md (66.6k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>explore/direct-build-worker.md (10.4k)
        participant X as budget-executor<br/>agents/{harness}/budget-executor.md (0.5k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (14.8k)
        participant E as sai-adversarial-expert-review-worker<br/>adversarial-expert-review/worker.md (9.3k)
        participant A as sai-archive-worker<br/>archive/worker.md (12.6k)
    end
    C->>I: ready prompt
    I-->>C: event: ready
    C->>I: --direct-build + document ref
    I-->>C: report ref (changed_files)
    C->>X: suite gate commands
    X-->>C: results
    opt new failures (≤ 3 rounds)
        C->>I: ordered finding list
        I-->>C: report ref
    end
    C->>B: prepare drafts (worker route only)
    B-->>C: draft transfer refs
    C->>B: execute order (validated draft set)
    B-->>C: written paths
    C->>E: review product from base_sha
    E-->>C: corrections in working tree
    C->>I: expert-change list (accept / reject)
    I-->>C: verdicts
    C->>A: archive execute order
    A-->>C: staged paths
    C->>A: --archive-commit-message
    A-->>C: message
    C->>X: git commit -F -
```

Every worker stretch runs inside a **no-commit guard window**
(`sai/policies/no-commit-guard.md`); only the coordinator commits.

## Obstacles

Budget of 3 attempts per blocked step (`step-1` … `step-8`, `step-2b`, `step-6c`,
`step-6d`), then escalation per `sai/policies/obstacle-escalation.md`. Force
majeure (unverifiable document, failed export, a correction that would change
agreed content) escalates at once. A non-clean end emits `intent=fail` to
`explore-slice@1` and parks the slice at its current step.

## Load tree

Root: `sai/commands/explore/direct-build-coordinator.md`, installed as `sai/commands/explore/direct-build-coordinator.md`. Always loaded: 166.9k; with every on-demand file: 328.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 38 nodes, 22 conditional, 3 skills, 0 unresolved, 328.0k chars
sai/commands/explore/direct-build-coordinator.md  (66.6k)
  sai/policies/public-chat.md  (7.1k)
  sai/policies/remember.md  (2.8k)
    [skill] token-efficient-languages
  [skill] safe-operations
  [skill] budget-executor
  sai/policies/tool-resolution.md  (7.7k)
    sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/command-execution.md  (5.1k)
  sai/policies/no-commit-guard.md  (11.2k)
  sai/policies/worker-report-transport.md  (12.1k)
    ? sai/policies/stage-machine-steps.md  (5.6k)
    ? sai/policies/worker-report-author.md  (2.6k)
    ? sai/policies/worker-report-receiver.md  (18.9k)
    ? sai/policies/worker-report-budget.md  (5.3k)
  sai/policies/stage-machine.md  (12.5k)
  sai/policies/stage-machine-documents.md  (10.0k)
  sai/policies/stage-machine-direct-build.md  (1.4k)
  sai/policies/repository-artifact-scope.md  (1.5k)
  sai/orchestration/workers/bindings/direct-build-worker.md  (2.6k)
    sai/policies/worker-lifecycle.md  (17.1k)
  sai/policies/slice-path-scope.md  (3.9k)
  sai/orchestration/workers/bindings/archive-worker.md  (2.6k)
  ? sai/policies/tool-results.md  (3.0k)
  ? sai/policies/test-execution.md  (15.4k)
  ? sai/policies/implementation-closing-report.md  (4.5k)
  ? sai/commands/explore/direct-build-resume.md  (4.6k)
  ? sai/policies/adversarial-expert-review.md  (27.1k)
    ? sai/orchestration/workers/bindings/adversarial-expert-review-worker.md  (2.6k)
      ? sai/policies/opencode-dispatch.md  (6.8k)
  ? sai/policies/obstacle-escalation.md  (6.4k)
  ? sai/policies/backlog-implementation-start.md  (11.5k)
  ? sai/policies/issue-origin-preservation.md  (3.7k)
  ? sai/orchestration/workers/bindings/backfill-worker.md  (2.6k)
  ? sai/policies/scenario-preservation.md  (3.2k)
  ? sai/policies/backfill-draft-validation.md  (3.8k)
  ? sai/policies/adr-ddr-criteria.md  (1.9k)
  ? sai/policies/decision-record-creation.md  (5.0k)
  ? sai/commands/explore/direct-build-expert-review.md  (5.3k)
  ? sai/policies/change-telemetry.md  (15.9k)
  ? sai/commands/build/publication.md  (5.7k)
```

```mermaid
flowchart LR
    N0["commands/explore/direct-build-coordinator.md (66.6k)<br/>Direct Build run"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/public-chat.md (7.1k)<br/>chat voice and language"]
        N2["policies/remember.md (2.8k)<br/>standing session rules"]
        N3["🔗 token-efficient-languages skill"]
        N4["🔗 safe-operations skill"]
        N5["🔗 budget-executor skill"]
        N6["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N7["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N8["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N9["policies/no-commit-guard.md (11.2k)<br/>HEAD-immobility guard"]
        N10["policies/worker-report-transport.md (12.1k)<br/>report file + hash transport"]
        N15["policies/stage-machine.md (12.5k)<br/>sai-state store and verbs"]
        N16["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N17["policies/stage-machine-direct-build.md (1.4k)<br/>direct-build-run@1"]
        N18["policies/repository-artifact-scope.md (1.5k)<br/>protected surfaces"]
        N19["🔗 orchestration/workers/bindings/direct-build-worker.md (2.6k)<br/>binding: creates sai-direct-build-worker"]
        N20["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
        N21["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N22["🔗 orchestration/workers/bindings/archive-worker.md (2.6k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N11["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N12["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N13["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N14["policies/worker-report-budget.md (5.3k)<br/>explorer, executor, subagent reports"]
        N23["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N24["policies/test-execution.md (15.4k)<br/>choose, run, classify tests"]
        N25["policies/implementation-closing-report.md (4.5k)<br/>closing report format"]
        N26["commands/explore/direct-build-resume.md (4.6k)<br/>resume a parked slice"]
        N27["policies/adversarial-expert-review.md (27.1k)<br/>expert review checkpoint"]
        N28["🔗 orchestration/workers/bindings/adversarial-expert-review-worker.md (2.6k)<br/>binding: creates sai-adversarial-expert-review-worker"]
        N29["policies/opencode-dispatch.md (6.8k)<br/>opencode-routed agents"]
        N30["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N31["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N32["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N33["🔗 orchestration/workers/bindings/backfill-worker.md (2.6k)<br/>binding: creates sai-backfill-worker"]
        N34["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N35["policies/backfill-draft-validation.md (3.8k)<br/>draft CLI validation"]
        N36["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N37["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N38["commands/explore/direct-build-expert-review.md (5.3k)<br/>Step 6c expert stage"]
        N39["policies/change-telemetry.md (15.9k)<br/>telemetry.md"]
        N40["🔗 commands/build/publication.md (5.7k)<br/>PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N0 --> N6
    N6 --> N7
    N0 --> N8
    N0 --> N9
    N0 --> N10
    N10 -.->|"progress report to a step machine"| N11
    N10 -.->|"saving a report as a routed worker"| N12
    N10 -.->|"subagent operation or report receipt"| N13
    N10 -.->|"dispatching a budget agent"| N14
    N0 --> N15
    N0 --> N16
    N0 --> N17
    N0 --> N18
    N0 --> N19
    N19 --> N20
    N0 --> N21
    N0 --> N22
    N0 -.->|"before reading a tool result"| N23
    N0 -.->|"Step 2b test runs"| N24
    N0 -.->|"terminal close"| N25
    N0 -.->|"intent=resume-direct-build"| N26
    N0 -.->|"Start 3b answer"| N27
    N27 --> N28
    N28 -.->|"route query answers opencode"| N29
    N0 -.->|"first obstacle"| N30
    N0 -.->|"Step 1"| N31
    N0 -.->|"Step 3"| N32
    N0 -.->|"Step 3, worker route"| N33
    N0 -.->|"Step 4"| N34
    N0 -.->|"Step 4"| N35
    N0 -.->|"Step 5"| N36
    N0 -.->|"Step 5, a decision qualifies"| N37
    N0 -.->|"Step 6c"| N38
    N0 -.->|"clean archive"| N39
    N0 -.->|"set answer yes"| N40
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N11,N12,N13,N14,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
> [build-publication](../shared/build-publication.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-explore` (caller, document provider) | [commands/sai-explore.md](../commands/sai-explore.md) |
| `sai-direct-build-worker` | [workers/sai-direct-build-worker.md](../workers/sai-direct-build-worker.md) |
| to-backlog skill (tool only, assignment) | [skills/to-backlog.md](../skills/to-backlog.md) |
| to-pr skill (§ 5, publication) | [skills/to-pr.md](../skills/to-pr.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| `sai-backfill-worker` | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| `sai-archive-worker` | [workers/sai-archive-worker.md](../workers/sai-archive-worker.md) |
| `sai-adversarial-expert-review-worker` | [workers/sai-adversarial-expert-review-worker.md](../workers/sai-adversarial-expert-review-worker.md) |
| `safe-operations`, `budget` (executor binding) | [safe-operations](../skills/safe-operations.md) · [budget](../skills/budget.md) |
| `/sai-direct-build` (other caller) | [commands/sai-direct-build.md](../commands/sai-direct-build.md) |

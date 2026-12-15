# Direct build coordinator

| | |
|---|---|
| Kind | Coordinator card, followed **in the main session** (not a subagent) |
| Size | Always loaded: 105.9k; with every on-demand file: 241.2k. |
| Card | `sai/commands/explore/direct-build-coordinator.md` |
| Satellites | `direct-build-resume.md`, `direct-build-expert.md` (same folder) |
| Invoked by | [`/sai-explore`](../commands/sai-explore.md) section 7 (`steps/pipeline-direct-build.md`); also [`/sai-direct-build`](../commands/sai-direct-build.md) as its document provider |
| Input | `--document-file <path>` + `--document-hash <sha256>` from `sai-state block --export` |
| State machine | `direct-build-run@1` (beside `explore-slice@1`, same session id) |

## Role

Turns the change document of one slice into implemented code, backfilled
specs, an archived change, and **one** final local commit, with no human in the
loop. It owns the workers, the checks, every commit (temporary per stage, then a
squash), and the terminal report. Explore keeps `active_change`, the three route
steps (`Build/Implement` → `Backfill` → `Archive`), and `explore-slice@1`.

## 1. Start

**Prompts:** Always loaded: 33.6k; with every on-demand file: 40.8k.

```mermaid
flowchart TD
    subgraph ST["direct-build-coordinator.md (23.5k) › § Start"]
        N{"<b>1.</b> New slice or<br/>intent=resume-direct-build?"}
        N -->|new| INIT["<b>1.</b> Start at Step 1, counters and attempts = 0"]
        INIT --> V{"<b>2.</b> Caller verified the pair,<br/>or change-document.js verify-file passes?"}
        V -->|yes| DIRS>"<b>3.</b> report dir + run dir (temp-root.js mkdtemp) → store start<br/>implementer watch file: change-document.js watch-paths"]
        DIRS --> ER["<b>3b.</b> Resolve expert agent answer once<br/>(held answer, expert.build, or the Start question)"]
        ER --> BIND["<b>4.</b> Binding direct-build-worker.md (10.1k)<br/>the implementer is created at Step 1, after its guard snapshot"]
    end
    N -.->|resume| RES
    subgraph RSM["direct-build-resume.md (7.2k) › § Resume"]
        RES["<b>1.</b> Recheck evidence · <b>2.</b> expert answer and checkpoint<br/><b>3.</b> load the role's binding, continue retained handles<br/><b>4.</b> deliver reports · <b>5.</b> No-effect check"]
    end
    V -->|no| FM["<b>§ Obstacles</b>: force majeure"]
    BIND --> S1[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class FM lazy
    style RSM stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> caller [`/sai-explore`](../commands/sai-explore.md#7-direct-build-route) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 23.5k; with every on-demand file: 39.0k.

Step numbers and titles are the card's (`## The run`). Each worker role lives
for the whole slice and is continued, never replaced, unless an obstacle forces
a hand-over.

```mermaid
flowchart TD
    subgraph RUN["direct-build-coordinator.md (23.5k) › § The run"]
        S1["🔗 <b>1. Implement</b><br/>backlog-implementation-start → slice_snapshot, guard snapshot (base_sha),<br/>baseline-dirty.txt → create sai-direct-build-worker (§ Coordinator cycle)"]
        S1 --> G>"<b>2b. Suite gate</b><br/>test-execution.md (15.5k): select, run, classify (test-select.js)"]
        G -->|"green or skipped"| S3
        G -->|"new failures, round ≤ 3"| GR["<b>¶ Gate round</b><br/>same implementer, finding list"] --> G
        G -->|"after round 3"| STOP["<b>¶ Stop</b><br/>no backfill / archive / commit"]
        S3{"<b>3. Sibling backfill preparation</b><br/>compose: no-specs eligible?"}
        S3 -->|"yes: <b>¶ No-specs route</b>"| NSP["drafts .openspec.yaml + proposal.md"]
        S3 -->|no| BF["🔗 sai-backfill-worker prepares drafts"]
        NSP --> S4N>"<b>4. Spec review</b> (no-specs route)<br/>validate-backfill-drafts.js validate,<br/>no scenario-preservation"]
        S4N --> S5
        BF --> S4>"<b>4. Spec review</b><br/>validate-backfill-drafts.js validate, scenario-preservation"]
        S4 --> S5{"<b>5. ADR/DDR pass</b><br/>routing test over Decisions"}
        S5 -->|"adr / ddr"| DR["Same implementer writes records + index"] --> NSQ
        S5 -->|none| NSQ{"No-specs route?"}
        NSQ -->|no| S6["<b>6. Backfill execution</b><br/>backfill writes the validated drafts"]
        NSQ -->|yes| S6N["<b>6. Backfill execution</b><br/>no worker, nothing written: references pass to Step 7"]
        S6 & S6N --> T1["<b>¶ Temporary commits</b>: stage one"]
        T1 --> S6C[["🔗 <b>6c. Expert agent</b> (section 3)"]]
        S6C --> T2["<b>¶ Temporary commits</b>: stage two<br/>only if the expert changed files"]
        T2 --> S6D>"<b>6d. Final verification</b><br/>related tests + one full suite"]
        S6D --> S7>"<b>7. Archive preparation</b><br/>archive-plan.js plan"]
        S7 --> S7B{"<b>7b. Prepare-time coverage check</b><br/>uncovered empty?"}
        S7B -->|no| FM2["Obstacle: no execute order"]
        S7B -->|yes| S8["🔗 <b>8. Archive execution</b><br/>archive-plan.js order → sai-archive-worker: sync, move, stage"]
        S8 --> SQ["<b>¶ Final commit</b><br/>1. squash_from · 2. foreign index aside · 3. reset --soft base_sha<br/>4. message by archive worker · 5. git commit"]
        SQ --> CF>"<b>¶ Closing footer</b><br/>archive-plan.js footer --amend"]
    end
    CF --> TEL
    subgraph CLOSE["direct-build-coordinator.md (23.5k) › § Close"]
        TEL["<b>¶ Change telemetry</b> (explore route)"] --> PUB{"<b>¶ Publication</b><br/>run view: publication = yes?"}
        PUB --> REP["Slice transition (explore route) → report:<br/>What you need to know · Execution details"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class S4,S4N,S5,S6C,TEL,PUB lazy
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
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [section 3](#3-expert-agent-stage-step-6c)

## 3. Expert agent stage (Step 6c)

**Prompts:** Always loaded: 0.0k; with every on-demand file: 17.3k.

```mermaid
flowchart TD
    subgraph ER["direct-build-expert.md (6.6k)"]
        WS["🔗 <b>§ Worker and scope</b><br/>sai-expert-worker"] --> FR["<b>1. First review</b><br/>expert corrects code and artifacts from base_sha"]
        FR --> DC{"<b>2. Diff check</b> + <b>¶ Test check</b><br/>within run paths?"}
        DC --> RL["<b>3. Relay</b><br/>expert-change list → same implementer"]
        RL --> NR{"<b>4. Next round</b><br/>rejected changes and round < 3?"}
        NR -->|yes| FR
        NR -->|no| CLS["<b>5. Close</b>"]
        CLS --> ASK(["Under ask: keep or revert the expert's final corrections"])
        ASK --> FV["<b>§ Final verification</b><br/>failures → same expert"]
        FV --> RP["<b>§ Report</b>: findings, expert.md (10.7k) closing lines"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style ER stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FR subagent
```

> **Links:** [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) (answers the expert-change list)

Route-step mapping for explore:

| Route step | Card steps | Checkpoint emitted |
|---|---|---|
| `Build/Implement` | 1, 2b | `build-implement` |
| `Backfill` | 3, 4, 5, 6, 6c, 6d | `backfill` |
| `Archive` | 7, 7b, 8, final commit | `archive` |

## 4. Workers

**Prompts:** Always loaded: 70.4k; with every on-demand file: 70.4k.

```mermaid
sequenceDiagram
    participant C as coordinator (explore session)<br/>direct-build-coordinator.md (23.5k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>explore/direct-build-worker.md (10.1k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (14.6k)
        participant E as sai-expert-worker<br/>expert/worker.md (9.8k)
        participant A as sai-archive-worker<br/>archive/worker.md (12.4k)
    end
    C->>C: slice_snapshot · guard snapshot · baseline-dirty.txt
    C->>I: create: --report-dir, --direct-build + document ref · watch launched
    I-->>C: report ref (changed_files)
    C->>C: suite gate commands · results
    opt new failures (≤ 3 rounds)
        C->>I: ordered finding list
        I-->>C: report ref
    end
    C->>B: create: prepare drafts (worker route only)
    B-->>C: draft transfer refs
    C->>B: execute order (validated draft set)
    B-->>C: written paths
    C->>E: create: review product from base_sha
    E-->>C: corrections in working tree
    C->>I: expert-change list (accept / reject)
    I-->>C: verdicts
    C->>A: create: archive execute order
    A-->>C: staged paths
    C->>A: --archive-commit-message
    A-->>C: message
    C->>C: git commit -F -
```

Every worker stretch runs inside a **no-commit guard window**
(`sai/policies/no-commit-guard.md`); only the coordinator commits.

## Obstacles

Budget of 3 attempts per blocked step (`step-1`, `step-2b`, `step-3` … `step-8`,
`step-6c`, `step-6d`), then escalation per `sai/policies/obstacle-escalation.md`. Force
majeure (unverifiable document, failed export, an unresolved `Fetch?`, a
correction that would change agreed content) escalates at once. A non-clean end emits `intent=fail` to
`explore-slice@1` and parks the slice at its current step.

## Load tree

Root: `sai/commands/explore/direct-build-coordinator.md`, installed as `sai/commands/explore/direct-build-coordinator.md`. Always loaded: 105.9k; with every on-demand file: 241.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 35 nodes, 24 conditional, 1 skills, 0 unresolved, 240.9k chars
sai/commands/explore/direct-build-coordinator.md  (23.5k)
  [skill] safe-operations
  sai/policies/test-execution.md  (15.5k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.8k)
  sai/policies/command-execution.md  (5.1k)
  sai/policies/no-commit-guard.md  (11.0k)
  sai/policies/worker-report-transport.md  (12.0k)
    ? sai/policies/worker-report-author.md  (3.2k)
    ? sai/policies/worker-report-budget.md  (5.4k)
  sai/orchestration/workers/bindings/direct-build-worker.md  (3.4k)
    sai/policies/worker-lifecycle.md  (17.5k)
  sai/policies/slice-path-scope.md  (3.9k)
  sai/orchestration/workers/bindings/archive-worker.md  (3.4k)
  ? sai/commands/explore/direct-build-resume.md  (7.2k)
  ? sai/policies/worker-report-receiver.md  (20.2k)
    ? sai/policies/stage-machine-steps.md  (3.6k)
      ? sai/policies/stage-machine.md  (5.9k)
  ? sai/policies/expert.md  (10.7k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (3.4k)
      ? sai/policies/opencode-dispatch.md  (7.3k)
  ? sai/policies/backlog-implementation-start.md  (11.5k)
  ? sai/orchestration/workers/bindings/backfill-worker.md  (3.4k)
  ? sai/policies/backfill-draft-validation.md  (4.0k)
  ? sai/policies/scenario-preservation.md  (3.2k)
    ? sai/policies/tool-results.md  (3.0k)
  ? sai/policies/issue-origin-preservation.md  (3.7k)
    ? sai/policies/stage-machine-documents.md  (4.3k)
  ? sai/policies/adr-ddr-criteria.md  (1.9k)
  ? sai/policies/decision-record-creation.md  (5.0k)
  ? sai/commands/explore/direct-build-expert.md  (6.6k)
  ? sai/policies/obstacle-escalation.md  (6.4k)
  ? sai/policies/change-telemetry.md  (4.8k)
  ? sai/commands/build/publication.md  (5.6k)
  ? sai/policies/implementation-closing-report.md  (4.1k)
  ? sai/policies/autonomy-audit-log.md  (0.9k)
```

```mermaid
flowchart LR
    N0["commands/explore/direct-build-coordinator.md (23.5k)<br/>Direct Build run"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 safe-operations skill"]
        N2["policies/test-execution.md (15.5k)<br/>choose, run, classify tests"]
        N3["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N5["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N6["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N7["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N10["🔗 orchestration/workers/bindings/direct-build-worker.md (3.4k)<br/>binding: creates sai-direct-build-worker"]
        N11["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
        N12["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N13["🔗 orchestration/workers/bindings/archive-worker.md (3.4k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N9["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N14["commands/explore/direct-build-resume.md (7.2k)<br/>resume a parked slice"]
        N15["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N16["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N17["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N18["policies/expert.md (10.7k)<br/>expert checkpoint"]
        N19["🔗 orchestration/workers/bindings/expert-worker.md (3.4k)<br/>binding: creates sai-expert-worker"]
        N20["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N21["🔗 policies/backlog-implementation-start.md (11.5k)<br/>assignment at implementation start"]
        N22["🔗 orchestration/workers/bindings/backfill-worker.md (3.4k)<br/>binding: creates sai-backfill-worker"]
        N23["policies/backfill-draft-validation.md (4.0k)<br/>draft CLI validation"]
        N24["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N25["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N26["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N27["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N28["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N29["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N30["commands/explore/direct-build-expert.md (6.6k)<br/>Step 6c expert stage"]
        N31["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N32["policies/change-telemetry.md (4.8k)<br/>telemetry.md"]
        N33["🔗 commands/build/publication.md (5.6k)<br/>PR publication"]
        N34["policies/implementation-closing-report.md (4.1k)<br/>closing report format"]
        N35["policies/autonomy-audit-log.md (0.9k)"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N3 --> N4
    N0 --> N5
    N0 --> N6
    N0 --> N7
    N7 -.->|"saving a report as a routed worker"| N8
    N7 -.->|"dispatching a budget agent"| N9
    N0 --> N10
    N10 --> N11
    N0 --> N12
    N0 --> N13
    N0 -.->|"intent=resume-direct-build"| N14
    N0 -.->|"subagent operation or report receipt"| N15
    N15 -.->|"progress report to a step machine"| N16
    N16 --> N17
    N0 -.->|"Start 3b answer"| N18
    N18 --> N19
    N19 -.->|"route query answers opencode"| N20
    N0 -.->|"Step 1"| N21
    N0 -.->|"Step 3, worker route"| N22
    N0 -.->|"Step 4"| N23
    N0 -.->|"Step 4"| N24
    N24 -.->|"before reading a tool result"| N25
    N0 -.->|"Step 3"| N26
    N26 -.->|"document registration, amendment, or export"| N27
    N0 -.->|"Step 5"| N28
    N0 -.->|"Step 5, a decision qualifies"| N29
    N0 -.->|"Step 6c"| N30
    N0 -.->|"first obstacle"| N31
    N0 -.->|"clean archive"| N32
    N0 -.->|"set answer yes"| N33
    N0 -.->|"terminal close"| N34
    N0 -.->|"on demand"| N35
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [backlog-implementation-start](../shared/backlog-implementation-start.md) ·
> [build-publication](../shared/build-publication.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

| Node | Page |
|---|---|
| `/sai-explore` (caller, document provider) | [commands/sai-explore.md](../commands/sai-explore.md) |
| `sai-direct-build-worker` | [workers/sai-direct-build-worker.md](../workers/sai-direct-build-worker.md) |
| to-backlog skill (tool only, assignment) | [skills/to-backlog.md](../skills/to-backlog.md) |
| to-pr skill (§ 5, publication) | [skills/to-pr.md](../skills/to-pr.md) |
| `sai-backfill-worker` | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| `sai-archive-worker` | [workers/sai-archive-worker.md](../workers/sai-archive-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `safe-operations` | [safe-operations](../skills/safe-operations.md) |
| `/sai-direct-build` (other caller) | [commands/sai-direct-build.md](../commands/sai-direct-build.md) |

# Direct build coordinator

| | |
|---|---|
| Kind | Coordinator card, followed **in the main session** (not a subagent) |
| Size | Always loaded: 78.9k; with every on-demand file: 146.9k. |
| Card | `sai/commands/explore/direct-build-coordinator.md` |
| Satellites | `direct-build-explore.md` (explore route only), `direct-build-resume.md`, `direct-build-expert.md` (same folder) |
| Invoked by | [`/sai-explore`](../commands/sai-explore.md) section 7 (`steps/pipeline-direct-build.md`); also [`/sai-direct-build`](../commands/sai-direct-build.md) as its document provider |
| Input | `--document-file <path>` + `--document-hash <sha256>`: from `sai-state block --export` on the explore route, the pair `invocation.js direct-build` verified on `/sai-direct-build` |
| State machine | run state in the conversation; on the explore route mirrored in `direct-build-run@1` (beside `explore-slice@1`, same session id) |

## Role

Turns the change document of one slice into implemented code, backfilled
specs, an archived change, and **one** final local commit, with no human in the
loop. The card is route-neutral: it owns the workers, the checks, every commit
(temporary per stage, then a squash, both through `direct-build-commit.js`), and
the terminal report, and records each fact in its run state. On the explore
route, `direct-build-explore.md` adds the store, resume, the document export,
the backlog start, telemetry, publication, and the slice transition; explore
keeps `active_change`, the three route steps (`Build/Implement` → `Backfill` →
`Archive`), and `explore-slice@1`.

## 1. Start

**Prompts:** Always loaded: 30.6k; with every on-demand file: 44.5k.

```mermaid
flowchart TD
    subgraph OV["direct-build-explore.md (6.4k) › § Start (explore route only)"]
        N{"<b>¶ Start 1</b><br/>intent=resume-direct-build?"}
        V["<b>¶ Start 2</b><br/>session, change and any held chain answer"]
    end
    N -->|"new slice, or /sai-direct-build"| INIT
    subgraph ST["direct-build-coordinator.md (21.9k) › § Start"]
        INIT["<b>1.</b> Start at Step 1, counters and attempts = 0"]
        INIT --> DIRS>"<b>3.</b> direct-build.js prepare: document, run directory, start, expert.build"]
        DIRS --> ER["<b>3b.</b> Resolve expert agent answer once<br/>(held answer, expert.build, or the Start question) → pass to launch"]
        ER --> BIND["<b>4.</b> Binding direct-build-worker.md (8.6k)"]
    end
    INIT -.->|"explore route"| V
    V --> DIRS
    N -.->|resume| RES
    subgraph RSM["direct-build-resume.md (7.5k) › § Resume"]
        RES["<b>1.</b> Recheck evidence · <b>2.</b> expert answer and checkpoint<br/><b>3.</b> load the role's binding, continue retained handles<br/><b>4.</b> deliver reports · <b>5.</b> No-effect check"]
    end
    DIRS -->|export or verification failed| FM["<b>§ Obstacles</b>: force majeure"]
    BIND --> S1[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class FM lazy
    style OV stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style RSM stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> caller [`/sai-explore`](../commands/sai-explore.md#7-direct-build-route) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 21.9k; with every on-demand file: 49.3k.

Before Step 1, Start runs `direct-build.js prepare` (export and verify the document, run directory, `start`, `expert.build`), and `launch` at Step 1 refuses an explore slice until its `assignment` is recorded. Step 3 runs the same tool's `backfill-prepare` and, on the worker route, `backfill-launch`.

Step numbers and titles are the card's (`## The run`). Each worker role lives
for the whole slice and is continued, never replaced, unless an obstacle forces
a hand-over.

```mermaid
flowchart TD
    subgraph RUN["direct-build-coordinator.md (21.9k) › § The run"]
        S1["🔗 <b>1. Implement</b><br/>(explore: steps/backlog-assignment.md (5.3k), then the assignment record) → direct-build.js launch: slice_snapshot,<br/>baseline-dirty.txt, report dir, checkpoint, guard snapshot last (base_sha) → create sai-direct-build-worker with the returned message"]
        S1 --> G>"<b>2b. Suite gate</b><br/>test-execution.md (15.6k): select, run, classify (test-select.js)"]
        G -->|"green or skipped"| S3
        G -->|"new failures, round ≤ 3"| GR["<b>¶ Gate round</b><br/>same implementer, finding list"] --> G
        G -->|"after round 3"| STOP["<b>¶ Stop</b><br/>no backfill / archive / commit"]
        S3{"<b>3. Sibling backfill preparation</b><br/>direct-build.js backfill-prepare: stage owned paths, transfer dir, compose:<br/>backfill_route no-specs?"}
        S3 -->|"yes: <b>¶ No-specs route</b>"| NSP["drafts .openspec.yaml + proposal.md"]
        S3 -->|no| BL["direct-build.js backfill-launch: report dir, message, guard snapshot last"] --> BF["🔗 sai-backfill-worker prepares drafts"]
        NSP --> S4N>"<b>4. Spec review</b> (no-specs route)<br/>validate-backfill-drafts.js validate<br/>(no spec to compare)"]
        S4N --> S5
        BF --> S4>"<b>4. Spec review</b><br/>validate-backfill-drafts.js validate<br/>(delta headers and scenarios inside)"]
        S4 --> S5{"<b>5. ADR/DDR pass</b><br/>routing test over Decisions"}
        S5 -->|"adr / ddr"| DR["Same implementer writes records + index"] --> NSQ
        S5 -->|none| NSQ{"No-specs route?"}
        NSQ -->|no| S6["<b>6. Backfill execution</b><br/>backfill writes the validated drafts"]
        NSQ -->|yes| S6N["<b>6. Backfill execution</b><br/>no worker, nothing written: references pass to Step 7"]
        S6 & S6N --> T1>"<b>¶ Temporary commits</b>: stage one<br/>direct-build-commit.js stage-commit"]
        T1 --> S6C[["🔗 <b>6c. Expert agent</b> (section 3)"]]
        S6C --> T2>"<b>¶ Temporary commits</b>: stage two, only if the expert changed files<br/>direct-build-commit.js stage-commit"]
        T2 --> S6D>"<b>6d. Final verification</b><br/>related tests + one full suite"]
        S6D --> S7>"<b>7. Archive preparation</b><br/>archive-plan.js plan --output run dir/archive-plan.json"]
        S7 --> S7B{"<b>7b. Prepare-time coverage check</b><br/>uncovered empty?"}
        S7B -->|no| FM2["Obstacle: no execute order"]
        S7B -->|yes| S8["🔗 <b>8. Archive execution</b><br/>archive-plan.js order → sai-archive-worker: sync, move, stage"]
        S8 --> SQ>"<b>¶ Final commit</b><br/>1. direct-build-commit.js squash-open (HEAD check, foreign index aside, soft reset)<br/>2. message by archive worker · 3. squash-commit --report (commit, restore)"]
        SQ --> CF>"<b>¶ Closing footer</b><br/>archive-plan.js footer --amend"]
    end
    S8 -.->|"explore route, before the final commit"| TEL
    CF -.->|"explore route"| PUB
    CF -->|"/sai-direct-build"| REP
    subgraph OVC["direct-build-explore.md (6.4k) › § Close"]
        TEL["<b>1. Change telemetry</b>"]
        PUB{"<b>2. Publication</b><br/>run view: publication = yes?"}
        PUB --> TR["<b>3. Slice transition</b>"]
    end
    TR --> REP
    subgraph CLOSE["direct-build-coordinator.md (21.9k) › § Close"]
        REP["Terminal report:<br/>What you need to know · Execution details"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class S4,S4N,S5,S6C lazy
    style OVC stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class GR,S6,S6D,S8,SQ subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class S1,G,BF,DR lazysub
```

On the explore route, `direct-build-explore.md` § Steps assigns the linked
issue at Step 1 through `steps/backlog-assignment.md` (subsection 2.1 below,
the [to-backlog](../skills/to-backlog.md) tool, no skill flow), and its § Close ›
**Publication** runs the [build publication](../shared/build-publication.md) →
[to-pr](../skills/to-pr.md) with its `unattended.md` overlay when the set's answer is `yes`.

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [to-backlog](../skills/to-backlog.md) · [to-pr](../skills/to-pr.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [section 3](#3-expert-agent-stage-step-6c)

### 2.1 Backlog assignment (Step 1, explore route)

**Prompts:** Always loaded: 0.0k; with every on-demand file: 5.3k.

| | |
|---|---|
| Kind | Explore step, loaded with `Fetch?` by `direct-build-explore.md` § Steps › Step 1 |
| Callers | This coordinator on the explore route only. Not callers: [`/sai-plan`](../commands/sai-plan.md) (its own `apply-assignment` call), [`/sai-direct-build`](../commands/sai-direct-build.md) (¶ No assignment), `/sai-build` |
| Tool | `to-backlog.js` `inspect-assignment-set`, `apply-assignment` ([to-backlog](../skills/to-backlog.md), tool only) |
| Guardrail | [safe-operations](../skills/safe-operations.md) before the first `apply-assignment` that may write |

Assigns this slice's linked issue to the authenticated user, or leaves it as
the user decided, before the implementer starts. The set-level answer of the
[`/sai-explore`](../commands/sai-explore.md) route selector covers every slice
of the set; a question is asked only when the issue no longer matches it, or
when no answer is held. An answer given here holds for this slice only.

```mermaid
flowchart TD
    subgraph BA["steps/backlog-assignment.md (5.3k)"]
        CHECK{"Held Skip or set-level skip?"} -->|no| RES>"<b>§ Resolution</b><br/>inspect-assignment-set on this slice's document"]
        CHECK -->|yes| NONE
        RES -->|unlinked| NONE["No remote operation"]
        RES --> HELD{"<b>§ Set-level answer</b><br/>held answer?"}
        NONE --> GO
        HELD -->|"assign · intent · keep · replace · omit-keep"| AP>"apply-assignment<br/>answer + expected actor and assignees"]
        HELD -->|"none held"| Q
        AP -->|verified started| GO["Record assignment → launch → implementer dispatch"]
        AP -->|ask| Q(["<b>§ Question</b><br/>Keep · Replace with actor · Skip · Stop<br/>or Assign actor · Skip · Stop"])
        Q -->|"Keep · Replace · Assign"| AP
        Q -->|Skip| SKIP["<b>§ Slice scope</b><br/>no remote operation; report: unassigned by user choice"]
        Q -->|Stop| END["Nothing starts; the chain ends"]
        RES -->|"failed row"| FH
        AP -->|"uncertain · not verified · rejected"| FH(["<b>§ Failure handling</b><br/>Retry · Skip · Stop"])
        FH -->|"Retry after uncertain"| VO>"apply-assignment verify_only: true<br/>never writes"]
        VO -->|started| GO
        VO -->|"not verified"| FH
        FH -->|"Retry after rejected"| AP
        FH -->|Skip| SKIP
        FH -->|Stop| END
        SKIP --> GO
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style BA stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

- Why the set-level answer asks no question on a match: the route selector
  already asked it once for the set; `apply-assignment` rechecks the issue,
  actor, and assignees before any write, so a change returns `ask`.
- Why Retry after `uncertain` is `verify_only`: a replayed write could apply
  twice; the verb never writes under it.

Selecting Direct Build, its unattended run, and a continuation `yes` never
approve an assignment or choose Skip.

> **Links:** [to-backlog](../skills/to-backlog.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [`/sai-explore`](../commands/sai-explore.md) (route selector, set-level answer) ·
> [`/sai-plan`](../commands/sai-plan.md) · [`/sai-direct-build`](../commands/sai-direct-build.md)

## 3. Expert agent stage (Step 6c)

**Prompts:** Always loaded: 0.0k; with every on-demand file: 17.0k.

```mermaid
flowchart TD
    subgraph ER["direct-build-expert.md (6.5k)"]
        WS["🔗 <b>§ Worker and scope</b><br/>sai-expert-worker"] --> FR["<b>1. First pass</b><br/>expert corrects code and artifacts from base_sha"]
        FR --> DC{"<b>2. Diff check</b> + <b>¶ Test check</b><br/>within run paths?"}
        DC --> RL["<b>3. Relay</b><br/>expert-change list → same implementer"]
        RL --> NR{"<b>4. Next round</b><br/>rejected changes and round < 3?"}
        NR -->|yes| FR
        NR -->|no| CLS["<b>5. Close</b>"]
        CLS --> ASK(["Under ask: keep or revert the expert's final corrections"])
        ASK --> FV["<b>§ Final verification</b><br/>failures → same expert"]
        FV --> RP["<b>§ Report</b>: findings, expert.md (10.4k) closing lines"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style ER stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FR subagent
```

> **Links:** [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) (answers the expert-change list)

Route-step mapping for explore:

| Route step | Card steps | Checkpoint recorded |
|---|---|---|
| `Build/Implement` | 1, 2b | `build-implement` |
| `Backfill` | 3, 4, 5, 6, 6c, 6d | `backfill` |
| `Archive` | 7, 7b, 8, final commit | `archive` |

## 4. Workers

**Prompts:** Always loaded: 57.0k; with every on-demand file: 57.0k.

```mermaid
sequenceDiagram
    participant C as coordinator (explore session)<br/>direct-build-coordinator.md (21.9k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>explore/direct-build-worker.md (8.6k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (6.3k)
        participant E as sai-expert-worker<br/>expert/worker.md (9.8k)
        participant A as sai-archive-worker<br/>archive/worker.md (1.5k) → archive/steps/direct-build-execute.md (7.7k), archive/steps/commit-message.md (1.2k)
    end
    C->>C: launch: slice_snapshot · baseline-dirty.txt · records · message · guard snapshot
    C->>I: create: --report-dir, --direct-build + document ref · watch launched
    I-->>C: report ref (changed_files)
    C->>C: suite gate commands · results
    opt new failures (≤ 3 rounds)
        C->>I: ordered finding list
        I-->>C: report ref
    end
    C->>C: backfill-prepare: stage owned paths · transfer dir · compose · backfill_route
    C->>C: backfill-launch (worker route only): report dir · message · guard snapshot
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
    C->>C: direct-build-commit.js squash-open
    C->>A: --archive-commit-message
    A-->>C: message report
    C->>C: direct-build-commit.js squash-commit --report
```

Every worker stretch runs inside a **no-commit guard window**
(`sai/policies/no-commit-guard.md`); only the coordinator commits.

## Obstacles

Budget of 3 attempts per blocked step (`step-1`, `step-2b`, `step-3` … `step-8`,
`step-6c`, `step-6d`), then escalation per `sai/policies/obstacle-escalation.md`. Force
majeure (unverifiable document, an unresolved `Fetch?`, a correction that would
change agreed content; on the explore route also a failed export) escalates at
once. On the explore route a non-clean end emits `intent=fail` to
`explore-slice@1` and parks the slice at its current step.

## Load tree

Root: `sai/commands/explore/direct-build-coordinator.md`, installed as `sai/commands/explore/direct-build-coordinator.md`. Always loaded: 78.9k; with every on-demand file: 146.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 26 nodes, 16 conditional, 1 skills, 0 unresolved, 147.1k chars
sai/commands/explore/direct-build-coordinator.md  (21.9k)
  [skill] safe-operations
  sai/policies/test-execution.md  (15.6k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/command-execution.md  (4.1k)
  sai/policies/no-commit-guard.md  (11.0k)
  sai/policies/subagent-coordinator.md  (8.5k)
    ? sai/policies/stage-machine-steps.md  (3.6k)
  sai/orchestration/workers/bindings/direct-build-worker.md  (1.7k)
  sai/policies/slice-path-scope.md  (3.9k)
  sai/orchestration/workers/bindings/archive-worker.md  (1.7k)
  ? sai/policies/expert.md  (10.4k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (1.7k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
  ? sai/orchestration/workers/bindings/backfill-worker.md  (1.7k)
  ? sai/policies/backfill-draft-validation.md  (3.7k)
  ? sai/policies/issue-origin-preservation.md  (3.7k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/stage-machine-documents.md  (4.3k)
      ? sai/policies/stage-machine.md  (5.9k)
  ? sai/policies/adr-ddr-criteria.md  (1.9k)
  ? sai/policies/decision-record-creation.md  (5.1k)
  ? sai/commands/explore/direct-build-expert.md  (6.5k)
  ? sai/policies/obstacle-escalation.md  (6.4k)
  ? sai/policies/implementation-closing-report.md  (4.1k)
  ? sai/policies/autonomy-audit-log.md  (0.9k)
```

```mermaid
flowchart LR
    N0["commands/explore/direct-build-coordinator.md (21.9k)<br/>Direct Build run"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 safe-operations skill"]
        N2["policies/test-execution.md (15.6k)<br/>choose, run, classify tests"]
        N3["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N5["policies/command-execution.md (4.1k)<br/>command mutation points"]
        N6["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N7["policies/subagent-coordinator.md (8.5k)<br/>run, receive, and dispose workers"]
        N9["🔗 orchestration/workers/bindings/direct-build-worker.md (1.7k)<br/>binding: creates sai-direct-build-worker"]
        N10["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N11["🔗 orchestration/workers/bindings/archive-worker.md (1.7k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N12["policies/expert.md (10.4k)<br/>expert checkpoint"]
        N13["🔗 orchestration/workers/bindings/expert-worker.md (1.7k)<br/>binding: creates sai-expert-worker"]
        N14["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N15["🔗 orchestration/workers/bindings/backfill-worker.md (1.7k)<br/>binding: creates sai-backfill-worker"]
        N16["policies/backfill-draft-validation.md (3.7k)<br/>draft CLI validation"]
        N17["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N18["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N19["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N20["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N21["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N22["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N23["commands/explore/direct-build-expert.md (6.5k)<br/>Step 6c expert stage"]
        N24["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N25["policies/implementation-closing-report.md (4.1k)<br/>closing report format"]
        N26["policies/autonomy-audit-log.md (0.9k)"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N3 --> N4
    N0 --> N5
    N0 --> N6
    N0 --> N7
    N7 -.->|"progress report to a step machine"| N8
    N0 --> N9
    N0 --> N10
    N0 --> N11
    N0 -.->|"Start 3b answer"| N12
    N12 --> N13
    N13 -.->|"route query answers opencode"| N14
    N0 -.->|"Step 3, worker route"| N15
    N0 -.->|"Step 4"| N16
    N0 -.->|"Step 3"| N17
    N17 -.->|"before reading a tool result"| N18
    N17 -.->|"document registration, amendment, or export"| N19
    N19 --> N20
    N0 -.->|"Step 5"| N21
    N0 -.->|"Step 5, a decision qualifies"| N22
    N0 -.->|"Step 6c"| N23
    N0 -.->|"first obstacle"| N24
    N0 -.->|"terminal close"| N25
    N0 -.->|"on demand"| N26
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [safe-operations](../skills/safe-operations.md) ·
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
| to-pr skill (`unattended.md`, publication) | [skills/to-pr.md](../skills/to-pr.md) |
| `sai-backfill-worker` | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| `sai-archive-worker` | [workers/sai-archive-worker.md](../workers/sai-archive-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `safe-operations` | [safe-operations](../skills/safe-operations.md) |
| `/sai-direct-build` (other caller) | [commands/sai-direct-build.md](../commands/sai-direct-build.md) |

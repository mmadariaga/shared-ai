# Direct build coordinator

| | |
|---|---|
| Kind | Coordinator card, followed **in the main session** (not a subagent) |
| Size | Always loaded: 80.9k; with every on-demand file: 149.0k. |
| Card | `sai/commands/direct-build/run.md` |
| Satellites | `expert-stage.md` (same folder) |
| Invoked by | [`/sai-direct-build`](../commands/sai-direct-build.md), which owns the document, the start-up questions, and the publication; [`/sai-explore`](../commands/sai-explore.md) only hands off to it |
| Input | `--document-file <path>` + `--document-hash <sha256>`: the pair `invocation.js direct-build` verified |
| State machine | none: the run state lives in the conversation, and the attempt file of the run directory keeps the references of `launch` and `backfill-prepare` |

## Role

Turns the change document of one change into implemented code, backfilled
specs, an archived change, and **one** final local commit, with no human in the
loop. The card owns the workers, the checks, every commit (temporary per stage,
then a squash, both through `direct-build-commit.js`), and the terminal report,
and keeps each fact in its run state. The `/sai-direct-build` command card owns
the input, the start-up questions, the publication, and the release of what it
opened; `/sai-explore` runs none of it and only prints the hand-off.

## 1. Start

**Prompts:** Always loaded: 23.3k; with every on-demand file: 23.3k.

```mermaid
flowchart TD
    subgraph ST["direct-build/run.md (21.4k) › § Start"]
        INIT["<b>1.</b> Start at Step 1, counters and attempts = 0"]
        INIT --> DIRS>"<b>3.</b> direct-build.js prepare: verify document, run directory, expert.build"]
        DIRS --> ER["<b>3b.</b> Resolve expert agent answer once<br/>(held answer, expert.build, or the Start question) → pass to launch"]
        ER --> BIND["<b>4.</b> Binding direct-build-worker.md (1.8k)"]
    end
    DIRS -->|verification failed| FM["<b>§ Obstacles</b>: force majeure"]
    BIND --> S1[["🔗 § The run (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class FM lazy
```

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> caller [`/sai-direct-build`](../commands/sai-direct-build.md) ·
> [section 2](#2-the-run)

## 2. The run

**Prompts:** Always loaded: 21.4k; with every on-demand file: 37.8k.

Before Step 1, Start runs `direct-build.js prepare` (verify the document, run directory, `expert.build`). Step 3 runs the same tool's `backfill-prepare` and, on the worker route, `backfill-launch`.

Step numbers and titles are the card's (`## The run`). Each worker role lives
for the whole slice and is continued, never replaced, unless an obstacle forces
a hand-over.

```mermaid
flowchart TD
    subgraph RUN["direct-build/run.md (21.4k) › § The run"]
        S1["🔗 <b>1. Implement</b><br/>direct-build.js launch: slice_snapshot,<br/>baseline-dirty.txt, report dir, attempt facts, guard snapshot last (base_sha) → create sai-direct-build-worker with the returned message"]
        S1 --> G>"<b>2b. Suite gate</b><br/>test-execution.md (16.3k): select, run, classify (test-select.js)"]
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
        S5 -->|"adr / ddr"| DR["Same implementer writes records + index"] --> S5B
        S5 -->|none| S5B["<b>5b. Glossary pass</b> (every run)<br/>same implementer writes the new and redefined terms"]
        S5B --> NSQ{"No-specs route?"}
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
    CF --> REP
    subgraph CLOSE["direct-build/run.md (21.4k) › § Close"]
        REP["Terminal report:<br/>status · Next step"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class S4,S4N,S5,S6C lazy
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class GR,S6,S6D,S8,SQ subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class S1,G,BF,DR,S5B lazysub
```

The `/sai-direct-build` card § Close then runs the publication through the
[build publication](../shared/build-publication.md) → [to-pr](../skills/to-pr.md)
with its `unattended.md` overlay when the held answer is `yes`.

> **Links:** [sai-direct-build-worker](../workers/sai-direct-build-worker.md) ·
> [to-pr](../skills/to-pr.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [section 3](#3-expert-agent-stage-step-6c)

## 3. Expert agent stage (Step 6c)

**Prompts:** Always loaded: 0.0k; with every on-demand file: 16.2k.

```mermaid
flowchart TD
    subgraph ER["expert-stage.md (6.4k)"]
        WS["🔗 <b>§ Worker and scope</b><br/>sai-expert-worker"] --> FR["<b>1. First pass</b><br/>expert corrects code and artifacts from base_sha"]
        FR --> DC{"<b>2. Diff check</b> + <b>¶ Test check</b><br/>within run paths?"}
        DC --> RL["<b>3. Relay</b><br/>expert-change list → same implementer"]
        RL --> NR{"<b>4. Next round</b><br/>rejected changes and round < 3?"}
        NR -->|yes| FR
        NR -->|no| CLS["<b>5. Close</b>"]
        CLS --> ASK(["Under ask: keep or revert the expert's final corrections"])
        ASK --> FV["<b>§ Final verification</b><br/>failures → same expert"]
        FV --> RP["<b>§ Report</b>: findings, expert.md (9.7k) closing lines"]
    end
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style ER stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FR subagent
```

> **Links:** [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [sai-direct-build-worker](../workers/sai-direct-build-worker.md) (answers the expert-change list)

Item mapping: `Build/Implement` is Steps 1 and 2b, `Backfill` is Steps 3, 4, 5, 6, 6c, and 6d, and `Archive` is Steps 7, 7b, 8, and the final commit.

## 4. Workers

**Prompts:** Always loaded: 57.9k; with every on-demand file: 57.9k.

```mermaid
sequenceDiagram
    participant C as coordinator (/sai-direct-build session)<br/>direct-build/run.md (21.4k)
    box rgba(37,99,235,0.12) Subagents
        participant I as sai-direct-build-worker<br/>direct-build/worker.md (9.6k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (6.3k)
        participant E as sai-expert-worker<br/>expert/worker.md (10.2k)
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
change agreed content) escalates at once. A stopped run does not resume: the
user runs the command again.

## Load tree

Root: `sai/commands/direct-build/run.md`, installed as `sai/commands/direct-build/run.md`. Always loaded: 80.9k; with every on-demand file: 149.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 26 nodes, 16 conditional, 1 skills, 0 unresolved, 149.2k chars
sai/commands/direct-build/run.md  (21.4k)
  [skill] safe-operations
  sai/policies/test-execution.md  (16.3k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
  sai/policies/command-execution.md  (4.1k)
  sai/policies/no-commit-guard.md  (11.0k)
  sai/policies/subagent-coordinator.md  (10.1k)
    ? sai/policies/stage-machine-steps.md  (3.6k)
  sai/orchestration/workers/bindings/direct-build-worker.md  (1.8k)
  sai/policies/slice-path-scope.md  (3.9k)
  sai/orchestration/workers/bindings/archive-worker.md  (1.8k)
  ? sai/policies/expert.md  (9.7k)
    ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
  ? sai/orchestration/workers/bindings/backfill-worker.md  (1.8k)
  ? sai/policies/backfill-draft-validation.md  (3.7k)
  ? sai/policies/issue-origin-preservation.md  (3.7k)
    ? sai/policies/tool-results.md  (3.2k)
    ? sai/policies/stage-machine-documents.md  (4.3k)
      ? sai/policies/stage-machine.md  (5.9k)
  ? sai/policies/adr-ddr-criteria.md  (1.9k)
  ? sai/policies/decision-record-creation.md  (5.1k)
  ? sai/commands/direct-build/expert-stage.md  (6.4k)
  ? sai/policies/obstacle-escalation.md  (6.4k)
  ? sai/policies/implementation-closing-report.md  (4.6k)
  ? sai/policies/autonomy-audit-log.md  (0.9k)
```

```mermaid
flowchart LR
    N0["commands/direct-build/run.md (21.4k)<br/>Direct Build run"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 safe-operations skill"]
        N2["policies/test-execution.md (16.3k)<br/>choose, run, classify tests"]
        N3["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N4["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N5["policies/command-execution.md (4.1k)<br/>command mutation points"]
        N6["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N7["policies/subagent-coordinator.md (10.1k)<br/>run, receive, and dispose workers"]
        N9["🔗 orchestration/workers/bindings/direct-build-worker.md (1.8k)<br/>binding: creates sai-direct-build-worker"]
        N10["policies/slice-path-scope.md (3.9k)<br/>slice path coverage"]
        N11["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N12["policies/expert.md (9.7k)<br/>expert checkpoint"]
        N13["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N14["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N15["🔗 orchestration/workers/bindings/backfill-worker.md (1.8k)<br/>binding: creates sai-backfill-worker"]
        N16["policies/backfill-draft-validation.md (3.7k)<br/>draft CLI validation"]
        N17["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N18["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N19["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N20["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N21["policies/adr-ddr-criteria.md (1.9k)<br/>decision-record routing"]
        N22["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N23["commands/direct-build/expert-stage.md (6.4k)<br/>Step 6c expert stage"]
        N24["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N25["policies/implementation-closing-report.md (4.6k)<br/>closing report format"]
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
| `/sai-direct-build` (caller, document owner) | [commands/sai-direct-build.md](../commands/sai-direct-build.md) |
| `sai-direct-build-worker` | [workers/sai-direct-build-worker.md](../workers/sai-direct-build-worker.md) |
| to-pr skill (`unattended.md`, publication) | [skills/to-pr.md](../skills/to-pr.md) |
| `sai-backfill-worker` | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| `sai-archive-worker` | [workers/sai-archive-worker.md](../workers/sai-archive-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `safe-operations` | [safe-operations](../skills/safe-operations.md) |

# Plan segment cycle

| | |
|---|---|
| Kind | Shared coordinator procedure (not a command, not a subagent) |
| Size | Always loaded: 47.9k; with every on-demand file: 57.4k. |
| Card | `sai/commands/plan/cycle.md` |
| Used by | [spec segment](plan-spec-segment.md), [design segment](plan-design-segment.md), and through them the [`/sai-plan` coordinator](sai-plan.md) |
| State machine | `plan-run@1` (identifiers and paths only), plus the segment's step machine (`spec-steps@1`, `design-steps@1`, `red-steps@1`) |

## Role

How one plan segment runs. The segment card names its worker binding, step
machine, steps, artifact paths, checks, review criteria, and closing report;
this file owns everything else: the run state, the worker conversation, the
answers to worker questions, the mechanical checks, obstacles, and resuming.
The worker only writes artifacts; it never runs git.

## 1. Run state

**Prompts:** Always loaded: 19.9k; with every on-demand file: 19.9k.

```mermaid
flowchart TD
    subgraph RS["cycle.md (19.9k) › § Run state › ¶ Opening the run"]
        SP[("spawn key plan-{name} → status")]
        SP --> K{"stage"}
        K -->|"running / escalated,<br/>dir inside SAI temp root"| RES[["🔗 § Resuming (section 4)<br/>interrupted run of an earlier invocation"]]
        K -->|"idle / completed / stopped"| FR>"Fresh run<br/>temp-root.js mkdtemp → start<br/>transfer.js open → report dir"]
        K -->|"dir outside the SAI temp root"| RET[("emit close outcome=stopped<br/>(old folder never read or deleted)")]
        RET --> FR
    end
```

> **Links:** [section 4](#4-resuming)

Whoever opened the run closes it. Inside `/sai-plan`, the plan coordinator opens
it and each segment only emits `segment-start` and `segment-done`.

## 2. The worker

**Prompts:** Always loaded: 19.9k; with every on-demand file: 19.9k.

```mermaid
flowchart TD
    subgraph W["cycle.md (19.9k) › § The worker"]
        CR["Create the segment's worker once<br/>(binding named by the segment card), ready prompt only"]
        CR --> RDY{"event: ready?"}
        RDY -->|no| OBS[["🔗 § Obstacles (section 3)"]]
        RDY -->|yes| PTR["¶ Pointers<br/>reset step machine → 'Active step: &lt;stage&gt; — follow &lt;next.follow&gt;'"]
        PTR --> MSG["¶ Reports<br/>first message opens with --report-dir;<br/>each message names {segment}-{k}.yaml"]
        MSG --> RCV>"transfer.js receive<br/>(¶ Undelivered reports: watch the directory)"]
        RCV --> ST{"report status"}
        ST -->|"completed + step_ids"| EM[("emit --add step_ids=…")] --> PTR
        ST -->|needs_input| Q{"¶ Questions<br/>who answers?"}
        Q -->|"document, feedback, artifacts, repo"| ASM["Answer + assumptions.md"]
        Q -->|"no source, no artifact impact"| CON["Most conservative reading<br/>(source: judgment)"]
        Q -->|"no source, changes artifacts"| FM["Force majeure escalation"]
        ASM & CON --> MSG
        ST -->|"last step reported"| CHK
        ST -->|"failed / cancelled"| OBS
    end
    CHK>"§ Mechanical checks"]
    CHK -->|fail| FIX["Fix message with the failing lines<br/>(an attempt of obstacle 'checks')"] --> CHK
    CHK -->|pass| CL["§ Closing the run<br/>dispose worker → segment-done"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class CHK subagent
```

- **¶ Warm and dispose:** every message ends with the warming switch; the worker
  is disposed on replacement, at the segment boundary, and at run close (the
  design workers live until the plan stage closes).
- **§ Research hand-over:** the spec worker's explorer reports reach the design
  brief as verified `<path> <sha256>` pointers, never rewritten.
- **§ Review** and **§ Commit:** a segment runs no review round and makes no
  commit; the plan stage of the coordinator does both.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) (research hand-over) ·
> [section 3](#3-obstacles)

## 3. Obstacles

**Prompts:** Always loaded: 19.9k; with every on-demand file: 19.9k.

```mermaid
flowchart TD
    subgraph OB["cycle.md (19.9k) › § Obstacles"]
        O["Obstacle: checks · worker · report-{k} · segment's own"]
        O --> A[("emit attempt")]
        A --> AP{"Approach"}
        AP --> CI["Corrected instruction<br/>(same worker; 2nd invalid report → replace)"]
        AP --> MR["Mechanical repair by the coordinator<br/>(never content)"]
        AP --> NW["New worker + handover-{segment}-{k}.md"]
        CI & MR & NW --> B{"3 attempts spent<br/>or force majeure?"}
        B -->|yes| ESC[("emit escalate → user: continue / stop")]
    end
```

## 4. Resuming

`§ Resuming` has two cases, and neither deletes an artifact:

- a context compaction inside one invocation emits `status`, reads the files it
  names, compares them with the artifacts on disk and `git log`, and continues at
  the segment `status` names, or at the plan stage;
- a new invocation that finds an interrupted run keeps its directory,
  `base.txt`, baseline, temporary commits, records, and answers, and runs every
  segment again: `segment-start` clears the completed segments and the expert
  checkpoint in `plan-run@1`.

With the store gone, the run state starts fresh with the counters at zero. An
`escalated` stage means the question was not answered: ask it again.

## Load tree

Root: `sai/commands/plan/cycle.md`, installed as `sai/commands/plan/cycle.md`. Always loaded: 47.9k; with every on-demand file: 57.4k.

Raw `fetch.js` output:

```text
graph: 1 entries, 6 nodes, 2 conditional, 0 skills, 0 unresolved, 57.4k chars
sai/commands/plan/cycle.md  (19.9k)
  sai/policies/obstacle-escalation.md  (6.4k)
  sai/policies/worker-report-receiver.md  (18.9k)
    sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/stage-machine-steps.md  (3.6k)
      ? sai/policies/stage-machine.md  (5.9k)
```

```mermaid
flowchart LR
    N0["commands/plan/cycle.md (19.9k)<br/>segment cycle"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N2["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N4["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N5["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 -.->|"progress report to a step machine"| N4
    N4 --> N5
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N4,N5 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Spec segment, design segment | [plan-spec-segment.md](plan-spec-segment.md) · [plan-design-segment.md](plan-design-segment.md) |
| `budget-executor`, `budget-explorer` | [workers/budget-executor.md](../workers/budget-executor.md) · [workers/budget-explorer.md](../workers/budget-explorer.md) |

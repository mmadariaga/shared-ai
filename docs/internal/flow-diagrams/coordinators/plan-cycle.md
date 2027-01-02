# Plan segment cycle

| | |
|---|---|
| Kind | Shared coordinator procedure (not a command, not a subagent) |
| Size | Always loaded: 17.2k; with every on-demand file: 25.2k. |
| Card | `sai/commands/plan/cycle.md` |
| Used by | [spec segment](plan-spec-segment.md), [design segment](plan-design-segment.md), and through them the [`/sai-plan` coordinator](sai-plan.md) |
| State machine | `plan-run@1` (identifiers and paths only), plus the segment's step machine (`spec-steps@1`, `design-steps@1`, `red-steps@1`) |

## Role

How one plan segment runs. The segment card names its worker binding, step
machine, steps, artifact paths, checks, review criteria, and closing report;
this file owns everything else: the run state, the worker conversation, the
answers to worker questions, the mechanical checks, obstacles, and resuming.
The worker writes artifacts and runs its checks; Plan verifies the evidence and owns Git.

## 1. Run state

**Prompts:** Always loaded: 10.8k; with every on-demand file: 10.8k.

```mermaid
flowchart TD
    subgraph RS["cycle.md (10.8k) › § Run state › ¶ Opening the run"]
        OPEN>"sai-state plan-open<br/>name, harness, project root"]
        OPEN -->|"fresh"| FR["Private run and report directories,<br/>initial base.txt, optional research directory"]
        OPEN -->|"recovered"| RE["Reuse active run: original base, baseline,<br/>temporary commits, records, and answers"]
        OPEN -->|"cannot open safely"| STOP["Explain the cause and stop before dispatch"]
    end
    FR --> GO["Start spec, then design and applicable plan RED"]
    RE -->|"resolve pending escalation, if any"| GO
```

The Plan coordinator alone opens and closes `plan-{name}`. The tool validates
the current harness's private root and owning Git worktree before reusing an active run. A failed
fresh report open closes the started run as stopped before cleaning its new
directory. An unavailable research directory is reported at close.

## 2. The worker

**Prompts:** Always loaded: 21.0k; with every on-demand file: 29.1k.

```mermaid
flowchart TD
    subgraph W["cycle.md (10.8k) › § The worker"]
        CR["Create the segment's worker once, through its binding's<br/>§ Create (binding named by the segment card)"]
        CR --> PTR["¶ Pointers<br/>step machine per stage-machine-steps<br/>fill Spec or Design segment brief template"]
        PTR --> MSG["¶ Reports<br/>one report dir per worker (spec: the plan-open dir; others: open --like);<br/>each message opens with --report-dir · --report-file and carries the pointer"]
        MSG --> RCV>"receive per subagent-coordinator.md (10.3k) § Receive<br/>(one watch per message on the worker's dir)"]
        RCV --> ST{"report status"}
        ST -->|"completed + step_ids"| EM[("emit --add step_ids=…")] --> PTR
        ST -->|needs_input| Q{"¶ Questions<br/>who answers?"}
        Q -->|"document, feedback, artifacts, repo"| ASM["Answer + assumptions.md"]
        Q -->|"no source, no artifact impact"| CON["Most conservative reading<br/>(source: judgment)"]
        Q -->|"no source, changes artifacts"| FM["Force majeure escalation"]
        ASM & CON --> MSG
        ST -->|"last step reported"| CHK
        ST -->|"failed / cancelled"| OBS[["🔗 § Obstacles (section 3)"]]
    end
    CHK>"§ Mechanical checks: verify current producer proof<br/>Plan RED: build from report + gate inputs → review → approve → run → verify"]
    CHK -.->|"receipts missing, step has checks"| REQ["validation.md (8.0k) ¶ Missing receipts<br/>open the proof channel if needed,<br/>request once from the same producer"]
    REQ -->|"receipts arrive"| CHK
    REQ -->|"all or part missing, producer gone,<br/>or channel cannot open (no request)"| OWN["validation.md (8.0k) ¶ Missing receipts<br/>coordinator runs each check without a receipt<br/>and records the reason in receipt-gaps.md"]
    OWN -->|fail| FIX
    OWN -->|pass| CL
    CHK -->|fail| FIX["Fix message with the failing lines<br/>(an attempt of obstacle 'checks')"] --> CHK
    CHK -->|pass| CL["§ Closing a segment<br/>evidence to Plan → segment-done"]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class REQ,OWN lazy
```

- **¶ Warm and dispose:** the cycle keeps only Plan's timings: Spec closes
  with its segment, design-lite is disposed on delivery, and plan RED closes with
  Design; the expert contrast uses a fresh design worker.
  The warming switch and the stop calls come from each worker's binding.
- **§ Research hand-over:** the spec worker's explorer reports reach the design
  brief as verified `<path> <sha256>` pointers, never rewritten.
- **§ Review** and **§ Commit:** a segment runs no review round and makes no
  commit; the plan stage of the coordinator does both.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) (research hand-over) ·
> [section 3](#3-obstacles)

## 3. Obstacles

**Prompts:** Always loaded: 10.8k; with every on-demand file: 10.8k.

```mermaid
flowchart TD
    subgraph OB["cycle.md (10.8k) › § Obstacles"]
        O["Obstacle: checks · worker · report-{k} · segment's own"]
        O --> AP["Attempts and approaches per the obstacle policy"]
        AP --> MR["Mechanical repair: delta header,<br/>single obvious cited path, heading"]
        AP --> NW["New worker + handover-{segment}-{k}.md<br/>starts at the first unsatisfied step"]
        MR & NW --> B{"3 attempts spent or Plan's force majeure?<br/>(artifact-changing question · foreign work in a committed path)"}
        B -->|yes| ESC[("escalation.md, then emit escalate")]
    end
```

## 4. Resuming

`§ Resuming` continues pending work after same-invocation context compaction.
Compare the run state with the files on disk and Git history to avoid doing
accepted steps or side effects twice. Replace a lost worker with a hand-over
without spending an attempt; reuse the active worker's recorded report
directory if available or open and record a replacement. Ask any pending escalation again.

A new invocation uses `plan-open` to recover as shown in [section 1](#1-run-state).
Its `segment-start` clears stale completion and the expert checkpoint in
`plan-run@1`. The in-directory fallback is for failed emits after opening.

## Load tree

Root: `sai/commands/plan/cycle.md`, installed as `sai/commands/plan/cycle.md`. Always loaded: 17.2k; with every on-demand file: 25.2k.

Raw `fetch.js` output:

```text
graph: 1 entries, 3 nodes, 1 conditional, 0 skills, 0 unresolved, 25.2k chars
sai/commands/plan/cycle.md  (10.8k)
  sai/policies/obstacle-escalation.md  (6.4k)
  ? sai/commands/plan/validation.md  (8.0k)
```

```mermaid
flowchart LR
    N0["commands/plan/cycle.md (10.8k)<br/>segment cycle"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N2["commands/plan/validation.md (8.0k)<br/>validation ownership and proof"]
    end
    N0 --> N1
    N0 -.->|"prepare or accept Plan proof"| N2
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N2 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Spec segment, design segment | [plan-spec-segment.md](plan-spec-segment.md) · [plan-design-segment.md](plan-design-segment.md) |
| `budget-executor`, `budget-explorer` | [workers/budget-executor.md](../workers/budget-executor.md) · [workers/budget-explorer.md](../workers/budget-explorer.md) |

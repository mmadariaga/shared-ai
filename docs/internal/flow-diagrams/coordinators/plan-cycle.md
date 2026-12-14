# Plan segment cycle

| | |
|---|---|
| Kind | Shared coordinator procedure (not a command, not a subagent) |
| Size | Always loaded: 42.4k; with every on-demand file: 56.3k. |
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

**Prompts:** Always loaded: 14.4k; with every on-demand file: 14.4k.

```mermaid
flowchart TD
    subgraph RS["cycle.md (14.4k) › § Run state › ¶ Opening the run"]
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

**Prompts:** Always loaded: 14.4k; with every on-demand file: 14.4k.

```mermaid
flowchart TD
    subgraph W["cycle.md (14.4k) › § The worker"]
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
    CHK>"§ Mechanical checks: verify current producer proof"]
    CHK -->|fail| FIX["Fix message with the failing lines<br/>(an attempt of obstacle 'checks')"] --> CHK
    CHK -->|pass| CL["§ Closing a segment<br/>dispose at last use → segment-done"]
```

- **¶ Warm and dispose:** every message ends with the warming switch; the worker
  is disposed on replacement, stop or last use. Spec and RED close with
  their segments; Design continues only for expert-related work.
- **§ Research hand-over:** the spec worker's explorer reports reach the design
  brief as verified `<path> <sha256>` pointers, never rewritten.
- **§ Review** and **§ Commit:** a segment runs no review round and makes no
  commit; the plan stage of the coordinator does both.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) (research hand-over) ·
> [section 3](#3-obstacles)

## 3. Obstacles

**Prompts:** Always loaded: 14.4k; with every on-demand file: 14.4k.

```mermaid
flowchart TD
    subgraph OB["cycle.md (14.4k) › § Obstacles"]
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

`§ Resuming` continues pending work after same-invocation context compaction.
Compare the run state with the files on disk and Git history to avoid doing
accepted steps or side effects twice. Replace a lost worker with a hand-over
without spending an attempt; reuse the report directory if available or open
and record a replacement. Ask any pending escalation again.

A new invocation uses `plan-open` to recover as shown in [section 1](#1-run-state).
Its `segment-start` clears stale completion and the expert checkpoint in
`plan-run@1`. The in-directory fallback is for failed emits after opening.

## Load tree

Root: `sai/commands/plan/cycle.md`, installed as `sai/commands/plan/cycle.md`. Always loaded: 42.4k; with every on-demand file: 56.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 7 nodes, 3 conditional, 0 skills, 0 unresolved, 56.3k chars
sai/commands/plan/cycle.md  (14.4k)
  sai/policies/obstacle-escalation.md  (6.4k)
  sai/policies/worker-report-receiver.md  (18.9k)
    sai/policies/tool-call-notes.md  (2.7k)
    ? sai/policies/stage-machine-steps.md  (3.6k)
      ? sai/policies/stage-machine.md  (5.9k)
  ? sai/commands/plan/validation.md  (4.4k)
```

```mermaid
flowchart LR
    N0["commands/plan/cycle.md (14.4k)<br/>segment cycle"]
    subgraph ALWAYS["Always loaded"]
        N1["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N2["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N3["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N4["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N5["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N6["commands/plan/validation.md (4.4k)<br/>validation ownership and proof"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 -.->|"progress report to a step machine"| N4
    N4 --> N5
    N0 -.->|"prepare or accept Plan proof"| N6
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N4,N5,N6 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

## Links

| Node | Page |
|---|---|
| `/sai-plan` coordinator | [coordinators/sai-plan.md](sai-plan.md) |
| Spec segment, design segment | [plan-spec-segment.md](plan-spec-segment.md) · [plan-design-segment.md](plan-design-segment.md) |
| `budget-executor`, `budget-explorer` | [workers/budget-executor.md](../workers/budget-executor.md) · [workers/budget-explorer.md](../workers/budget-explorer.md) |

# `/sai-merge`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 38.5k; with every on-demand file: 68.3k. |
| Wrappers | `commands/claude/sai-merge.md`, `commands/opencode/sai-merge.md` |
| Card | `sai/commands/merge/coordinator.md` (only this command loads it) |
| Worker | [`sai-merge-worker`](../workers/sai-merge-worker.md) (`merge/worker.md`): one integrator and one fresh reviewer per run |
| State machine | `merge-run@2` (key `merge-{worktree_id}-{branch}`), opened by `sai-state merge-open` and closed by `sai-state merge-close`; a `merge-run@1` session is never resumed (`legacy`) |
| User page | [`docs/commands/sai-merge.md`](../../../commands/sai-merge.md) |

## Role

Integrates a branch into the current one by merge, rebase, or squash-rebase and
finalizes locally. The coordinator asks the start questions (branch, method,
autostash, in one picker call), runs `merge.js` for every mechanical check,
launches the integrator and the reviewer, carries escalations to the user, and
writes the closing report. The integrator decides every conflict by commit
intent, repairs ADR/DDR collisions, runs the selected tests, and makes the local
commit. Nothing is pushed.

## 1. Invocation and Start

**Prompts:** Always loaded: 0.7k; with every on-demand file: 0.7k.

```mermaid
flowchart TD
    W["commands/{harness}/sai-merge.md (0.7k)<br/>InvocationEnvelope"] --> S1>"1. merge.js preflight --arguments"]
    S1 -->|"verdict refused"| E1["Print its message (end)"]
    S1 -->|"operation or named branch"| S2[("2. sai-state merge-open --probe")]
    S2 -->|none| S3
    S2 -->|"resumed"| RES[["🔗 § Resuming (section 4)"]]
    S2 -->|"owned, foreign, or legacy"| E2["Print the reason, touch nothing (end)"]
    S1 -->|no branch or operation| S3(["3. Branch · Method · Autostash; probe chosen branch"])
    S3 -->|"cancelled or required autostash unavailable or declined"| E3["End, nothing launched"]
    S3 --> S4{"4. arguments.staged?"}
    S4 -->|yes| E4["End, naming the staged paths"]
    S4 -->|no| S5>"5. merge.js simulate (advisory)"]
    S5 --> S6[("6. merge-open: run dir · start · simulation · baseline")]
    S6 -->|"stale-closed"| E6["End"]
    S6 --> S7>"7. merge.js provenance"]
    S7 -->|"source already in HEAD"| E5["Close with no changes"]
    S7 --> S8>"8. test-select.js command"]
    S8 --> S9[("9. launch event")]
    S9 --> S10>"10. Launch: merge --no-commit · rebase · squash, then rebase"]
```

`merge.js preflight --help` gives the parse and the ordered `open_questions`. On
Claude Code a branch question with fewer than 2 candidates is asked first in
plain text. Without a native picker the method is a merge and no autostash is
asked. A required autostash needs consent. Every launch goes to section 2.

> **Links:** [fetch](../skills/fetch.md) · [section 2](#2-integration) ·
> [section 3](#3-review-and-verification) · [section 4](#4-finalize-run-state-and-close)

## 2. Integration

**Prompts:** Always loaded: 8.7k; with every on-demand file: 8.7k.

```mermaid
flowchart TD
    I1["🔗 merge/worker.md (8.7k): create the integrator, integrator mode<br/>emit record (report-dir)"] --> I2>"Resolve and stage, continue rebase through all stops,<br/>check archives and repair collisions"]
    I2 -->|"escalations"| Q(["Picker: current behavior · selected behavior · leave in progress · abort"])
    Q -->|"answers, same worker"| I2
    Q -->|"dismissed"| E1["Close escalated, operation left in progress"]
    I2 -->|"three attempts exhausted"| Q2(["Ask the user"])
    I2 -->|"completed"| R["🔗 § Review (section 3)"]
```

A merge has its integration staged and no commit yet; a rebase has finished its
stops. The worker reports escalations only for commit intent that cannot decide,
and the coordinator asks once per escalation set.

> **Links:** [sai-merge-worker](../workers/sai-merge-worker.md) · [section 3](#3-review-and-verification)

## 3. Review and verification

**Prompts:** Always loaded: 8.7k; with every on-demand file: 8.7k.

```mermaid
flowchart TD
    R1["🔗 merge/worker.md (8.7k): create a reviewer, reviewer mode<br/>read-only, final tree vs source"] --> R2{"findings?"}
    R2 -->|yes| R3["Send the findings once: the integrator corrects each defect"]
    R2 -->|no| V1
    R3 --> V1
    V1["Verify: the worker runs the selected tests on the final tree"] --> V2{"new failure?"}
    V2 -->|yes, once| V3["Send the failure record once: the integrator corrects it"]
    V2 -->|no| V4
    V3 --> V4
    V4{"full_suite_tree reported?"} -->|yes| V5["Emit full-suite with that tree"]
    V4 -->|no| F["🔗 § Finalize (section 4)"]
    V5 --> F
```

The reviewer runs once. Findings the integrator does not correct, and failures
that remain after one correction, are reported, and the merge is finalized
anyway. An unavailable verification (no command, an ambiguous command, no suite)
never stops the run.

> **Links:** [sai-merge-worker](../workers/sai-merge-worker.md) · [section 4](#4-finalize-run-state-and-close)

## 4. Finalize, run state, and close

**Prompts:** Always loaded: 9.0k; with every on-demand file: 9.0k.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> running: start (merge-open, fresh)
    running --> running: launch · record · full-suite · attempt
    running --> escalated: escalate {obstacle}
    escalated --> running: answer choice=continue
    escalated --> stopped: answer choice=stop
    running --> completed: close outcome=completed
    running --> stopped: close outcome=stopped
    completed --> [*]
    stopped --> [*]
    note right of running: merge/coordinator.md (9.0k) § Run state · § Resuming · § Close
```

**Finalize:** the coordinator sends `finalize`; the integrator commits the merge
or the rebase's correction commit and reports the new `HEAD`. The coordinator
then disposes the integrator and any reviewer still alive.

**§ Resuming:** `merge-open` answers `resumed` for a running or escalated run of
the named branch whose operation is active or whose finished rebase still needs work, `owned` when another branch's run
owns it, `legacy` for a run the previous version started (never resumed), and
`foreign` otherwise. The git state wins over the store; the integrator reads it
before anything else.

**§ Close:** print the closing report, then run `sai-state merge-close`: a
completed run's directories go with it; a stopped or escalated run keeps them,
marked with `closed.txt`. The report names the method, branches, `HEAD` and
commits, the simulation against the real stops, every conflict decision, the
review findings, the verification, collision repairs, assumptions, escalations,
the restore command `git reset --hard <sha>`, a needed force push, and a stash
left behind.

| Outcome | Last lines |
|---|---|
| Integration finalized | Closing report, then `Merge done.` |
| Already integrated, left in progress, aborted, escalation dismissed, stop | Closing report with the blocker, the options, and the answer; no closing line |

> **Links:** [sai-merge-worker](../workers/sai-merge-worker.md)

## Load tree

Root: `commands/claude/sai-merge.md`, installed as `commands/sai-merge.md`. Always loaded: 38.5k; with every on-demand file: 68.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 15 nodes, 6 conditional, 3 skills, 0 unresolved, 68.2k chars
commands/sai-merge.md  (0.7k)
  [skill] fetch
  sai/commands/merge/coordinator.md  (9.0k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/policies/chat-language.md  (3.1k)
    ? sai/policies/tool-results.md  (3.2k)
    ? sai/orchestration/workers/bindings/merge-worker.md  (1.8k)
      ? sai/policies/subagent-coordinator.md  (10.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
```

```mermaid
flowchart LR
    N0["commands/sai-merge.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/merge/coordinator.md (9.0k)<br/>merge card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/tool-source.md (1.6k)"]
        N10["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N11["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N12["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N13["🔗 orchestration/workers/bindings/merge-worker.md (1.8k)<br/>binding: creates sai-merge-worker"]
        N14["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N15["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N16["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N17["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N7 --> N9
    N2 --> N10
    N2 --> N11
    N2 -.->|"before reading a tool result"| N12
    N2 -.->|"first judgment step needs the worker"| N13
    N13 --> N14
    N14 -.->|"progress report to a step machine"| N15
    N15 --> N16
    N13 -.->|"route query answers opencode"| N17
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N12,N13,N14,N15,N16,N17 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-merge-worker](../workers/sai-merge-worker.md)

## Links

| Node | Page |
|---|---|
| `sai-merge-worker` | [workers/sai-merge-worker.md](../workers/sai-merge-worker.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |

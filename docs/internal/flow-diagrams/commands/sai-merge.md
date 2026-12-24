# `/sai-merge`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 54.3k; with every on-demand file: 104.8k. |
| Wrappers | `commands/claude/sai-merge.md`, `commands/opencode/sai-merge.md` |
| Card | `sai/commands/merge/coordinator.md` (only this command loads it) |
| Worker | [`sai-merge-worker`](../workers/sai-merge-worker.md) (`merge/worker.md` → `steps/*.md`), created at the first judgment step (resolve, reuse, final-tree or test correction), one per run |
| State machine | `merge-run@1` (key `merge-{worktree_id}-{branch}`), opened by `sai-state merge-open` and closed by `sai-state merge-close` |
| User page | [`docs/commands/sai-merge.md`](../../../commands/sai-merge.md) |

## Role

Integrates a branch into the current one by merge, rebase, or squash-rebase and
finalizes locally. It asks only at the start (branch, method, autostash, in one
picker call) and on escalation. `merge.js` supplies the mechanical evidence and
its contracts live in each subcommand's `--help` (preflight with the parsed
arguments, simulation, conflict records, the shortcut, write and resolution
checks, duplicates, the collision plan and its `renumber`); `sai-state
merge-open` and `merge-close` own the run's opening, ownership lookup, and
cleanup. The coordinator decides shortcuts, reviews every written resolution,
runs every test and git mutation, and the one merge worker judges by commit
intent and writes resolution text through `merge.js write`. Nothing is pushed.

## 1. Invocation and Start

**Prompts:** Always loaded: 27.0k; with every on-demand file: 27.0k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-merge.md (0.7k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name merge, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> S1
    subgraph ST["merge/coordinator.md (26.4k) › § Start"]
        S1>"1. merge.js preflight --arguments"]
        S1 -->|"arguments.verdict refused"| E1["Print its message (end)"]
        S1 -->|"operation in progress"| S2[("2. sai-state merge-open")]
        S2 -->|"resumed"| RES[["🔗 § Resuming (section 4)"]]
        S2 -->|"owned or foreign"| E2["Print why and who owns it (end)"]
        S1 --> S3(["3. One picker call: the open_questions<br/>Branch · Method · Autostash"])
        S3 -->|"cancelled, or rebase/squash refused autostash"| E3["End, nothing launched"]
        S3 --> S4{"4. arguments.staged?"}
        S4 -->|yes| E4["End, naming the staged paths"]
        S4 -->|no| S5>"5. merge.js simulate (advisory)"]
        S5 --> S6[("6. sai-state merge-open<br/>run dir · start · record simulation ·<br/>stash-base.txt · baseline-dirty.txt")]
        S6 -->|"stale-closed"| E6["Report the run ended outside the command (end)"]
        S6 --> S7>"7. merge.js provenance --record provenance.json"]
        S7 -->|"source already an ancestor of HEAD"| E5["Close with no changes"]
        S7 --> S8>"8. test-select.js command → assumptions.md"]
        S8 --> S9[("9. launch event · merge.js valid")]
        S9 --> S10>"10. Launch<br/>merge --no-ff --no-commit · rebase · squash: reset --soft + commit, then rebase"]
    end
    S10 -->|"unmerged index"| STOP[["🔗 § A conflict stop (section 2)"]]
    S10 -->|"clean launch"| FIN[["🔗 § Final (section 3)"]]
```

`merge.js preflight --help` gives the parse (refusal message, `--squash` over
`--rebase`, the `origin/` rule) and the ordered `open_questions`. On Claude Code
a branch question with fewer than 2 candidates is asked first in plain text,
because `AskUserQuestion` needs at least 2 options. Without a native picker the
method is a merge and no autostash is asked. `merge-open` owns the simulation
directory until it records it.

> **Links:** [fetch](../skills/fetch.md) ·
> [section 2](#2-a-conflict-stop) ·
> [section 3](#3-final) ·
> [section 4](#4-run-state-resuming-and-close)

## 2. A conflict stop

**Prompts:** Always loaded: 30.9k; with every on-demand file: 32.7k.

```mermaid
flowchart TD
    subgraph CS["merge/coordinator.md (26.4k) › § A conflict stop"]
        C1>"1. Capture<br/>stop event · merge.js conflicts --record stop-{n}.json"]
        C1 --> C2{"2. Shortcut<br/>stage 3 already contained in stage 2?<br/>(safety check + commit and line indicators)"}
        C2 --> SC>"merge.js shortcut → stop-{n}-shortcuts.md<br/>(checkout --ours + materialized check, working tree only)<br/>record shortcut · git add passed"]
        SC --> REST{"Files left?"}
        REST -->|none| C8
        REST -->|"yes: conflicts --record stop-{n}-rest.json"| C3{"3. Reuse<br/>signature.id in recipes.md?"}
        C3 -->|yes| RU["🔗 Active step: reuse → sai-merge-worker<br/>check --partial · one review, no fix rounds<br/>incremental-review.md (4.5k) at the first review"]
        RU -->|"failed, rejected, or finding"| C4
        RU -->|passed| C7
        C3 -->|no| C4["🔗 4. Resolve<br/>§ The worker: create sai-merge-worker if none<br/>bindings/merge-worker.md (1.8k)<br/>Active step: resolve"]
        C4 --> ESC{"Report lists escalations?"}
        ESC -->|yes| C5(["5. Escalation<br/>current behavior / selected behavior / leave in progress / abort"])
        C5 -->|"chosen resolution"| C4
        ESC -->|no| CHK>"merge.js resolution --source report --phase authored<br/>(payload from the report's resolution record) ·<br/>git checkout --ours/--theirs → --phase materialized · recipes.md"]
        CHK --> C6{"6. Review (≤ 3 rounds)<br/>incremental-review.md (4.5k) unless step 3 loaded it<br/>merge.js bundle"}
        C6 -->|"findings"| FX["🔗 Findings → sai-merge-worker (resolve pointer)"]
        FX --> C6
        C6 -->|"clean, or open after round 3 → findings.md"| C7["7. Stage: git add"]
        C7 --> C8{"8. Continue"}
    end
    C8 -->|merge| FIN[["🔗 § Final (section 3)"]]
    C8 -->|"rebase: GIT_EDITOR=true git rebase --continue"| NX{"Unmerged again?"}
    NX -->|yes| C1
    NX -->|"finished"| FIN
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class RU,FX subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class C4 lazysub
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class C6 lazy
```

The merge-worker binding is a `Fetch?` of § The worker, loaded only when the
first judgment step needs a worker; `incremental-review.md` is a `Fetch?`
loaded before the first review pass of a stop, the reuse review (step 3) or
step 6, whichever comes first. A rejected shortcut file gets its captured bytes back and goes to the
worker. Escalation (step 5) spends no attempt and accepts no recipe from that
stop. A merge has at most one stop; a rebase may have several, all with the
same worker.

> **Links:** [sai-merge-worker](../workers/sai-merge-worker.md) ·
> [section 3](#3-final)

## 3. Final

**Prompts:** Always loaded: 26.4k; with every on-demand file: 42.7k.

```mermaid
flowchart TD
    subgraph FN["merge/coordinator.md (26.4k) › § Final"]
        F1>"1. Final-tree review<br/>diff vs source over every touched file ·<br/>merge.js duplicates → final-review.md"]
        F1 -->|findings| FC["🔗 Active step: final-correction → sai-merge-worker<br/>merge.js correction --source report → resolve with the snapshot"]
        FC --> F1
        F1 --> F2>"2. Verify<br/>test-execution.md (16.3k) ·<br/>test-select.js select on conflicted + corrected files ·<br/>merge.js verify"]
        F2 -->|"new failure"| TC["🔗 Active step: test-correction → sai-merge-worker<br/>merge.js correction --source report → resolve · verify again"]
        TC --> F2
        F2 --> FS{"classify conflicted files:<br/>production or build?"}
        FS -->|"yes, tree ≠ full_suite_tree"| FULL>"One full suite · merge.js verify → full-suite event"]
        FS -->|"no, or same tree"| F3
        FULL --> F3>"3. Collision<br/>merge.js collision --input-file provenance.json"]
        F3 -->|"repair-required"| AP>"merge.js renumber --dirty-baseline (working tree;<br/>a dirty path refuses, reported) · git mv lines · stage"]
        F3 -->|"no collision, or escalations only"| F4
        AP --> F4["4. Finalize<br/>dispose the worker · merge commit, or correction / repair commits ·<br/>merge.js status · stash check"]
    end
    F4 --> CL[["🔗 § Close (section 4)"]]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class FC,TC subagent
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class F2 lazy
```

Tests run once, on the final tree, after the review so its corrections are
tested too; a merge with no conflict and no correction runs no test and loads
no `test-execution.md`. Failures are classified with `merge.js verify` reruns
and `test-select.js swap` / `restore` at the pre-launch `HEAD`; only a new
failure blocks (obstacle `new-failure`). An untrusted selection runs the
degraded set, never the full suite. On a rebase the corrections go into one
extra local commit. The collision plan (suffixes by introduction date, ADR
0173c) comes from the tool; its escalations are reported and never modified.

> **Links:** [sai-merge-worker](../workers/sai-merge-worker.md) ·
> [section 4](#4-run-state-resuming-and-close)

## 4. Run state, resuming, and close

**Prompts:** Always loaded: 26.4k; with every on-demand file: 26.4k.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> running: start {dir} (merge-open, fresh)
    running --> running: launch · stop · full-suite · attempt · record
    running --> escalated: escalate {obstacle}
    escalated --> running: answer choice=continue
    escalated --> stopped: answer choice=stop
    running --> stopped: close outcome=stopped (merge-open stale-closed, no operation in progress)
    running --> completed: close outcome=completed (merge-close)
    running --> stopped: close outcome=stopped (merge-close)
    escalated --> escalated: close outcome=escalated (merge-close, dismissed)
    completed --> [*]
    stopped --> [*]
    note right of running: merge/coordinator.md (26.4k) § Run state · § Resuming · § Close
```

**§ Resuming:** `merge-open` answers `resumed` for a `running` or `escalated`
run of the named branch whose operation is in progress (`store: lost` when it
rebuilt the run directory from a `provenance.json` of the integrated commit in a
directory with no `closed.txt`), `owned` when another
branch's run owns it, and `foreign` otherwise. The coordinator emits `status`,
reads the files the state references, and lets the git state (`MERGE_HEAD`,
rebase directory, unmerged and staged paths) win over the store. It continues at
the first unfinished part of the stop; a shortcut listed in
`stop-{n}-shortcuts.md` is checked again with `merge.js shortcut`, not decided
again. A lost worker handle gets a new worker with `handover-{k}.md`, spending
no attempt.

**§ Close:** dispose any live worker, print the closing report, then run
`sai-state merge-close`: a completed run's run, simulation, and report
directories go with it; a stopped or escalated run keeps them, marked with
`closed.txt` so no later run resumes it, and the report says where. The closing report names the method, branches, `HEAD` and commits,
the simulation against the real stops, every resolution, the final-tree review,
the verification, pending findings, collision repairs, assumptions,
escalations, the restore command `git reset --hard <sha>`, a needed force push,
and a stash left behind.

| Outcome | Last lines |
|---|---|
| Integration finalized | Closing report, then `Merge done.` |
| Already integrated, left in progress, aborted, escalation dismissed, stop | Closing report with the blocker, the options, and the answer; no closing line |

## Obstacles

Named `stop-{n}`, `final-review`, `test-command`, `new-failure`, or `collision`,
each under `obstacle-escalation.md` (budgets of 3, `attempt`, force majeure,
the option that leaves everything as it is). The merge-specific approach is a
different correction (other region text, or a whole-side choice); a new worker
gets `handover-{k}.md`. Commit intent that cannot decide is force majeure. The
escalation options add accepting a `new-failure` and finalizing, and aborting
the operation in progress.

## Load tree

Root: `commands/claude/sai-merge.md`, installed as `commands/sai-merge.md`. Always loaded: 54.3k; with every on-demand file: 104.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 16 nodes, 8 conditional, 3 skills, 0 unresolved, 104.7k chars
commands/sai-merge.md  (0.7k)
  [skill] fetch
  sai/commands/merge/coordinator.md  (26.4k)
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
      ? sai/policies/subagent-coordinator.md  (10.1k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/policies/incremental-review.md  (4.5k)
    ? sai/policies/test-execution.md  (16.3k)
```

```mermaid
flowchart LR
    N0["commands/sai-merge.md (0.7k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/merge/coordinator.md (26.4k)<br/>merge card"]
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
        N11["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N12["🔗 orchestration/workers/bindings/merge-worker.md (1.8k)<br/>binding: creates sai-merge-worker"]
        N13["policies/subagent-coordinator.md (10.1k)<br/>run, receive, and dispose workers"]
        N14["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N15["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N16["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N17["policies/incremental-review.md (4.5k)<br/>review passes and deltas"]
        N18["policies/test-execution.md (16.3k)<br/>choose, run, classify tests"]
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
    N2 -.->|"first review pass of a stop (step 3 or 6)"| N18
    N2 -.->|"Final 2, conflicted or corrected files"| N19
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N12,N13,N14,N15,N16,N17,N18,N19 lazy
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

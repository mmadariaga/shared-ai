# `/sai-build`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 34.3k; with every on-demand file: 265.9k. |
| Wrappers | `commands/claude/sai-build.md`, `commands/opencode/sai-build.md` |
| Card | `sai/commands/build/coordinator.md` → [`/sai-build` coordinator](../coordinators/sai-build.md) |
| Satellites | `sai/commands/build/expert-checkpoint.md`, `publication.md` |
| Segment | [implement segment](../coordinators/implement-segment.md) (`sai/commands/implement/coordinator.md`) |
| State machines | `implement-run@1` (key `implement-{name}`), `red-steps@1`, `green-steps@1` |
| User page | [`docs/commands/sai-build.md`](../../../commands/sai-build.md) |

## Role

Builds one planned change in one run: the implement segment turns the plan
tests green step by step, two optional expert stages review the build, decision
records are written, one full suite verifies the final tree, and the run's
commits are squashed into one local commit. The only questions come at the
start, before any worker exists, except the one reconciliation question per
expert stage that the `ask` answer chose at Start (keep or revert a disagreement
still open after round 3). The coordinator card holds the whole flow; this page
covers the invocation and the run as the user sees it.

## 1. Invocation and Start

**Prompts:** Always loaded: 31.7k; with every on-demand file: 59.6k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-build.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> PRE
    PRE["<b>Preamble and § Goal</b><br/>policies/public-chat.md (4.4k) · policies/tool-resolution.md (7.7k) ·<br/>policies/chat-language.md (3.0k)"] --> S
    subgraph ST["build/coordinator.md (15.9k) › § Start"]
        S>"invocation.js build --cwd <project-root><br/>parse flags · refuse unknown options · resolve one change · startable check"]
        S --> TR["policies/tool-results.md (3.0k)<br/>before reading the result"]
        TR --> BAD{"ok?"}
        BAD -->|"ok: false"| END1["message (end, before state, questions, writes, or workers)"]
        BAD -->|"ok: true"| NAME["change_name · publish · expert · parent_branch"]
    end
    NAME --> WARM["<b>Read and begin warming</b> before ownership and questions<br/>policies/cache-warming.md (24.8k), selective read"] --> NEXT[["🔗 Ownership and answers (section 2)"]]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class TR,WARM lazy
```

`invocation.js build` owns the whole entry: it parses the options, accepts
at most one kebab-case change name or selects the sole non-archive change
directory with a `tasks.md`, and checks that the selected plan is startable. A
refusal is final and precedes the state read, the questions, every write, and
every worker. An unknown option is refused by name before a change is
selected. The coordinator reads its warming sections from
`policies/cache-warming.md` only after an accepted verdict, then begins warming
before ownership and the first question, so a refused entry neither reads nor
touches the warming chain. The coordinator keeps `publish` and `expert` as
inputs to its answers, `change_name` as the one identity downstream, and
`parent_branch` for the implementation segment.

> **Links:** [fetch](../skills/fetch.md) ·
> [implement segment](../coordinators/implement-segment.md) ·
> [section 2](#2-questions-before-the-first-worker)

## 2. Questions before the first worker

**Prompts:** Always loaded: 15.9k; with every on-demand file: 76.7k.

The answers are resolved after the accepted entry verdict and the build-ownership
check, before the implement segment is loaded, so a refused start asks nothing
and no worker exists yet. The `implement-{name}` session is spawned only to
inspect state; the implement segment opens or recovers the run after the answers
resolve, and the answers are recorded then.

```mermaid
flowchart TD
    subgraph BS["build/coordinator.md (15.9k) › § Build state"]
        R[("1. Read before any question<br/>status of implement-run@1 (no start)")]
        R --> OWN{"build_owner = deep-review?"}
        OWN -->|yes| DQ(["Discard and start / Stop"])
        DQ -->|stop| END["🔗 Cannot start /sai-build: an interrupted /sai-deep-review … (end)"]
        DQ -.->|discard| SAFE[["🔗 safe-operations skill"]]
        SAFE --> RET["restore swaps · close stopped · build_reset ·<br/>remove its build directory"]
    end
    OWN -.->|no| PA
    RET -.-> PA
    subgraph ANS["build/coordinator.md (15.9k)"]
        PA[["🔗 § Publication answer<br/>publication-answer.md (3.0k) § Resolve the answer<br/>Publish ready request / Publish draft request / Do not publish"]]
        PA -.-> ER["§ Expert agent answer<br/>expert.md (10.2k) § The answer"]
    end
    ER -.->|proceed| RUN[["🔗 Load and open or recover Implement<br/>implement/coordinator.md (47.6k): change_name · parent_branch · session id"]]
    RUN --> REC[("Record resolved answers:<br/>kind=publication, kind=expert_answer")]
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class PA,ER,RUN,SAFE lazy
```

If the publication question would be needed on a detached HEAD, it is skipped
and no publication answer is recorded. A run that fails, stops, or ends on an
unanswered escalation publishes nothing.

> **Links:** [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [implement segment](../coordinators/implement-segment.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [`/sai-deep-review`](sai-deep-review.md) (owner of an interrupted build state)

## 3. Run and close

**Prompts:** Always loaded: 45.5k; with every on-demand file: 45.5k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-build<br/>build/coordinator.md (15.9k)<br/>build/expert-checkpoint.md (9.7k)
    box rgba(37,99,235,0.12) Subagents
        participant G as sai-3-green-worker<br/>implement/green-worker.md (2.6k)
        participant R as sai-3-red-worker<br/>implement/red-worker.md (1.8k)
        participant X as expert agenter<br/>expert/worker.md (9.6k)
        participant V as sai-4-review-worker<br/>review/worker.md (5.9k)
    end
    U->>C: /sai-build <name> [options]
    C->>U: discard, expert agent, publication questions (only unresolved ones)
    U-->>C: answers
    loop each step of tasks.md
        opt a finding needs a test
            C->>R: finding brief
            R-->>C: failing test
        end
        C->>G: step brief
        G-->>C: production code
        C->>C: step tests + selection
        C->>C: review passes, step commit
    end
    C->>C: change-wide scenario coverage · audit findings (one step cycle each)
    opt answer auto / ask
        C->>X: expert stage: review the whole build
        loop ≤ 3 feedback rounds, while a pass changes files
            X-->>C: changes in the working tree
            C->>G: expert-change list
            G-->>C: accept / reject
            C->>X: feedback round (the answers)
        end
        C->>U: under ask, a rejection open: keep or revert?
        C->>C: temporary commit (expert stage, when a pass changed files)
        C->>V: review stage: mode patch
        V-->>C: patches
        loop ≤ 3 counter rounds, while a retirement is disputed
            C->>X: patch answers
            X-->>C: accept / retire
            C->>V: counters (the retirements)
            V-->>C: disputes
        end
        C->>U: under ask, a dispute open: keep or revert?
        C->>C: temporary commit (review stage, when patched)
    end
    C->>C: decision records
    C->>C: final verification (full suite once)
    C->>C: squash → one commit → telemetry → publication
    C-->>U: reports + archive hint + Build done.
```

| Outcome | Last lines |
|---|---|
| Final verification passed, final commit made | Archive hint `/sai-archive {name} --push yes` (push confirmed) or `--push no`, then `Build done.` |
| Final verification still fails after the expert's last round | Stopped report: temporary commits, failing check, retry `/sai-build {name}` |
| Segment 1 failed, stopped, or blocked | Its report, no closing line |

> **Links:** [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [implement segment](../coordinators/implement-segment.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [build publication](../shared/build-publication.md)

## Load tree

Root: `commands/claude/sai-build.md`, installed as `commands/sai-build.md`. Always loaded: 34.3k; with every on-demand file: 265.9k.

Raw `fetch.js` output:

```text
graph: 1 entries, 34 nodes, 32 conditional, 5 skills, 0 unresolved, 265.8k chars
commands/sai-build.md  (0.6k)
  [skill] fetch
  sai/commands/build/coordinator.md  (15.9k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (7.7k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/chat-language.md  (3.0k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/publication-answer.md  (3.0k)
    ? sai/policies/expert.md  (10.2k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (2.6k)
        ? sai/policies/worker-lifecycle.md  (17.0k)
        ? sai/policies/opencode-dispatch.md  (6.7k)
    ? [skill] safe-operations
    ? sai/commands/implement/coordinator.md  (47.6k)
      ? sai/policies/remember.md  (2.8k)
        ? [skill] token-efficient-languages
      ? [skill] budget-executor
      ? [skill] budget-explorer
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/test-execution.md  (15.3k)
      ? sai/policies/finding-state.md  (3.5k)
      ? sai/policies/incremental-review.md  (4.4k)
      ? sai/policies/stage-machine-steps.md  (3.6k)
        ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/worker-report-transport.md  (11.8k)
        ? sai/policies/worker-report-author.md  (2.6k)
        ? sai/policies/worker-report-receiver.md  (18.9k)
        ? sai/policies/worker-report-budget.md  (5.2k)
      ? sai/policies/artifact-review-contract.md  (4.8k)
      ? sai/orchestration/workers/bindings/green-worker.md  (2.6k)
      ? sai/orchestration/workers/bindings/red-worker.md  (2.6k)
      ? sai/policies/inherent-risk.md  (5.2k)
      ? sai/policies/sai-learnings-format.md  (7.9k)
      ? sai/policies/decision-record-creation.md  (5.0k)
    ? sai/commands/build/expert-checkpoint.md  (9.7k)
      ? sai/orchestration/workers/bindings/review-worker.md  (2.6k)
    ? sai/policies/change-telemetry.md  (15.0k)
    ? sai/commands/build/publication.md  (5.7k)
```

```mermaid
flowchart LR
    N0["commands/sai-build.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/build/coordinator.md (15.9k)<br/>build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N8["🔗 policies/publication-answer.md (3.0k)<br/>publication choice and target authorization"]
        N9["policies/expert.md (10.2k)<br/>expert checkpoint"]
        N10["🔗 orchestration/workers/bindings/expert-worker.md (2.6k)<br/>binding: creates sai-expert-worker"]
        N11["policies/worker-lifecycle.md (17.0k)<br/>dispose workers and helpers"]
        N12["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
        N13["🔗 safe-operations skill"]
        N14["🔗 commands/implement/coordinator.md (47.6k)<br/>implement segment"]
        N15["policies/remember.md (2.8k)<br/>standing session rules"]
        N16["🔗 token-efficient-languages skill"]
        N17["🔗 budget-executor skill"]
        N18["🔗 budget-explorer skill"]
        N19["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N20["policies/test-execution.md (15.3k)<br/>choose, run, classify tests"]
        N21["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N22["policies/incremental-review.md (4.4k)<br/>review passes and deltas"]
        N23["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N24["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N25["policies/worker-report-transport.md (11.8k)<br/>report file + hash transport"]
        N26["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N27["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N28["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
        N29["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N30["🔗 orchestration/workers/bindings/green-worker.md (2.6k)<br/>binding: creates sai-3-green-worker"]
        N31["🔗 orchestration/workers/bindings/red-worker.md (2.6k)<br/>binding: creates sai-3-red-worker"]
        N32["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N33["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
        N34["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N35["🔗 commands/build/expert-checkpoint.md (9.7k)<br/>expert and review stages"]
        N36["🔗 orchestration/workers/bindings/review-worker.md (2.6k)<br/>binding: creates sai-4-review-worker"]
        N37["policies/change-telemetry.md (15.0k)<br/>telemetry.md"]
        N38["🔗 commands/build/publication.md (5.7k)<br/>PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 -.->|"before reading a tool result"| N7
    N2 -.->|"before resolving the publication answer"| N8
    N2 -.->|"expert agent answer"| N9
    N9 --> N10
    N10 --> N11
    N10 -.->|"route query answers opencode"| N12
    N2 -.->|"discard an interrupted Deep Review run"| N13
    N2 -.->|"accepted verdict, ownership and answers"| N14
    N14 --> N15
    N15 --> N16
    N14 --> N17
    N14 --> N18
    N14 --> N19
    N14 --> N20
    N14 --> N21
    N14 --> N22
    N14 --> N23
    N23 --> N24
    N14 --> N25
    N25 -.->|"saving a report as a routed worker"| N26
    N25 -.->|"subagent operation or report receipt"| N27
    N25 -.->|"dispatching a budget agent"| N28
    N14 --> N29
    N14 --> N30
    N14 -.->|"a finding first needs a test"| N31
    N14 -.->|"Close 1, audit finding fixed"| N32
    N14 -.->|"Close 2, a deviation qualifies"| N33
    N14 -.->|"Close 3, invoked directly"| N34
    N2 -.->|"answer auto or ask, no checkpoint"| N35
    N35 -.->|"review stage"| N36
    N2 -.->|"after the final commit"| N37
    N2 -.->|"answer yes or draft, build completed"| N38
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](../coordinators/implement-segment.md) ·
> [sai-build](../coordinators/sai-build.md) ·
> [build-publication](../shared/build-publication.md) ·
> [publication-answer](../shared/publication-answer.md) ·
> [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md)

## Links

Index of every node this page cites; each section also links its own at its foot.

| Node | Page |
|---|---|
| `/sai-build` coordinator (the card) | [coordinators/sai-build.md](../coordinators/sai-build.md) |
| Implement segment | [coordinators/implement-segment.md](../coordinators/implement-segment.md) |
| Build workers | [sai-3-red-worker](../workers/sai-3-red-worker.md) · [sai-3-green-worker](../workers/sai-3-green-worker.md) · [sai-4-review-worker](../workers/sai-4-review-worker.md) |
| `sai-expert-worker` | [workers/sai-expert-worker.md](../workers/sai-expert-worker.md) |
| `budget-executor` | [workers/budget-executor.md](../workers/budget-executor.md) |
| Build publication | [shared/build-publication.md](../shared/build-publication.md) |
| Publication answer | [shared/publication-answer.md](../shared/publication-answer.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| safe-operations | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-plan` (writes the plan this command builds) | [commands/sai-plan.md](sai-plan.md) |
| `/sai-deep-review` | [commands/sai-deep-review.md](sai-deep-review.md) |
| `/sai-archive` (the archive hint) | [commands/sai-archive.md](sai-archive.md) |

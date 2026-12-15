# `/sai-build`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 34.3k; with every on-demand file: 274.8k. |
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

**Prompts:** Always loaded: 31.5k; with every on-demand file: 59.2k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-build.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> PRE
    PRE["<b>Preamble and § Goal</b><br/>policies/public-chat.md (4.4k) · policies/tool-resolution.md (7.8k) ·<br/>policies/chat-language.md (3.0k)"] --> S
    subgraph ST["build/coordinator.md (15.7k) › § Start"]
        S>"invocation.js build --cwd <project-root><br/>parse flags · refuse unknown options · resolve one change · startable check"]
        S --> TR["policies/tool-results.md (3.0k)<br/>before reading the result"]
        TR --> BAD{"ok?"}
        BAD -->|"ok: false"| END1["message (end, before state, questions, writes, or workers)"]
        BAD -->|"ok: true"| NAME["change_name · publish · expert · parent_branch"]
    end
    NAME --> WARM["<b>Read and begin warming</b> before ownership and questions<br/>policies/cache-warming.md (24.6k), selective read"] --> NEXT[["🔗 Ownership and answers (section 2)"]]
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

**Prompts:** Always loaded: 15.7k; with every on-demand file: 85.2k.

After acceptance and warming Begin, one read-only inspection verifies ownership
and classifies continuity. It resolves both answer sources unless a conflict
requires explicit discard. The first state write in an ordinary run is the
opening, after the answers and before any implementation work.

```mermaid
flowchart TD
    subgraph BS["build/coordinator.md (15.7k) › § Ownership and continuity"]
        R>"sai-state implement-inspect"]
        R --> OWN{"Verified ownership?"}
        OWN -->|unsafe| END["Stop"]
        OWN -.->|conflict| DQ(["🔗 implement-ownership.md (1.1k)<br/>Native: Discard and start / Stop"])
        DQ -->|"stop, cancelled, unavailable"| END
        DQ -.->|discard| SAFE[["🔗 safe-operations skill"]]
        SAFE --> RET>"sai-state implement-discard<br/>restore, retire, return new verdict"]
    end
    OWN -->|clear| A
    RET --> A
    subgraph ANS["build/coordinator.md (15.7k) › § Answers"]
        A{"Fresh positive, publication pending,<br/>or matching saved evidence?"}
        A -.->|yes| PA[["🔗 ¶ Publication answer<br/>publication-answer.md (2.9k)<br/>to-pr.js authorization-target for fresh positives and pending questions"]]
        A -->|no| Q
        PA --> Q{"Any question outstanding?"}
        Q -.->|yes| ROUND(["¶ Answer round<br/>question-rounds.md (2.2k) · question-context.md (2.0k) · remember.md (2.8k)<br/>publication, then expert.md (10.7k)<br/>native picker round or interactive text"])
        ROUND -->|unavailable| END
    end
    Q -.->|no| RUN
    ROUND -.->|settled| RUN[["🔗 Load implement/coordinator.md (47.8k)<br/>with change_name and parent_branch"]]
    RUN --> OPEN>"sai-state build-open<br/>Prepare or recover Build and Implement with the held id;<br/>record answers and matching evidence"]
    OPEN -->|failure| END
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DQ,PA,ROUND,RUN,SAFE lazy
```

If the publication question would be needed on a detached HEAD, it is skipped
and no publication answer is recorded. A run that fails, stops, or ends on an
unanswered escalation publishes nothing.

> **Links:** [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [publication answer](../shared/publication-answer.md) ·
> [shared Implement ownership conflict](../shared/implement-ownership.md) ·
> [to-pr](../skills/to-pr.md) (`authorization-target`, tool only) ·
> [implement segment](../coordinators/implement-segment.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [`/sai-deep-review`](sai-deep-review.md) (owner of an interrupted build state)

## 3. Run and close

**Prompts:** Always loaded: 52.7k; with every on-demand file: 52.7k.

Starts at the successful `build-open` of section 2; the start-up questions are drawn there.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-build<br/>build/coordinator.md (15.7k)<br/>build/expert-checkpoint.md (12.9k)<br/>implement/proof.md (3.3k)
    participant T as plan-git.js · plan-proof.js
    box rgba(37,99,235,0.12) Subagents
        participant G as sai-3-green-worker<br/>implement/green-worker.md (3.0k)
        participant R as sai-3-red-worker<br/>implement/red-worker.md (2.1k)
        participant X as sai-expert-worker<br/>expert/worker.md (9.8k)
        participant V as sai-4-review-worker<br/>review/worker.md (5.9k)
    end
    Note over C: build-open succeeded and rewrote answers.txt with this invocation's flag replacements
    opt every task checked and no open fixable finding
        C->>C: segment 1 completes: no test command, no test
    end
    C->>T: baseline (build directory, chain base)
    loop each step of tasks.md, then each audit finding
        C->>C: the step's own plan tests (expected red, all green closes without GREEN)
        opt a finding or a wrong plan test needs the fix RED
            C->>T: snapshot
            C->>R: brief (+ proof check)
            R-->>C: failing test + receipt
            C->>T: verify receipt · scope
        end
        C->>T: snapshot
        C->>G: step brief (+ proof check)
        G-->>C: production code + receipt
        C->>T: verify receipt · scope (adopt in-surface, restore tests, escalate unknown)
        C->>C: selected tests not covered by proof
        C->>C: review passes (step-mode coverage when tests changed)
        C->>T: checkpoint (step commit, own message)
    end
    opt answer auto / ask and stages not handled
        C->>C: product fixed from base..build_head
        alt empty product
            C->>C: expert_checkpoint skipped, dispose kept GREEN
        else product present
            C->>C: review_base recorded when absent
            opt expert stage not closed
                C->>T: snapshot
                C->>X: expert stage (expert.md (10.7k) § Worker pass)
                loop ≤ 3 feedback rounds, while a pass changes files
                    X-->>C: changes
                    C->>T: scope over the product
                    C->>G: expert-change list
                    G-->>C: accept / reject
                    C->>X: feedback round
                end
                C->>U: under ask, a rejection open: keep or revert?
                C->>T: checkpoint (expert stage) · expert_checkpoint expert
            end
            C->>V: review stage: mode patch from review_base
            V-->>C: patches
            loop ≤ 3 counter rounds, while a retirement is disputed
                C->>X: patch answers
                X-->>C: accept / retire
                C->>V: counters
                V-->>C: disputes
            end
            C->>U: under ask, a dispute open: keep or revert?
            C->>T: checkpoint (review stage) · expert_checkpoint done
        end
    end
    C->>T: checkpoint (decision records)
    C->>T: snapshot
    C->>C: final verification (full suite once)
    opt failure and an expert
        C->>X: ≤ 3 correction rounds (failed tests with proof)
    end
    C->>T: finalize (squash bound to the verified snapshot) · build_reset
    C->>C: telemetry → publication (stage disagreements + pending-findings.md)
    C-->>U: Answers line + reports + archive hint + Build done.
```

| Outcome | Last lines |
|---|---|
| Final verification passed, final commit made | `Answers:` line when a flag replaced an answer, archive hint `/sai-archive {name} --push yes` (push confirmed) or `--push no`, then `Build done.` |
| Final verification still fails after the expert's last round | `Answers:` line, stopped report: temporary commits, failing check, retry `/sai-build {name}` (under `no`: fix it, or `--expert auto`) |
| Segment 1 failed, stopped, or blocked | `Answers:` line, its report, no closing line |

> **Links:** [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [implement segment](../coordinators/implement-segment.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [build publication](../shared/build-publication.md)

## Load tree

Root: `commands/claude/sai-build.md`, installed as `commands/sai-build.md`. Always loaded: 34.3k; with every on-demand file: 274.8k.

Raw `fetch.js` output:

```text
graph: 1 entries, 38 nodes, 36 conditional, 5 skills, 0 unresolved, 274.7k chars
commands/sai-build.md  (0.6k)
  [skill] fetch
  sai/commands/build/coordinator.md  (15.7k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.8k)
    sai/policies/chat-language.md  (3.0k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/policies/implement-ownership.md  (1.1k)
      ? [skill] safe-operations
    ? sai/policies/publication-answer.md  (2.9k)
    ? sai/policies/expert.md  (10.7k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (3.4k)
        ? sai/policies/worker-lifecycle.md  (17.5k)
        ? sai/policies/worker-report-receiver.md  (20.2k)
          ? sai/policies/stage-machine-steps.md  (3.6k)
            ? sai/policies/stage-machine.md  (5.9k)
        ? sai/policies/opencode-dispatch.md  (7.3k)
    ? sai/policies/question-rounds.md  (2.2k)
    ? sai/policies/question-context.md  (2.0k)
    ? sai/policies/remember.md  (2.8k)
      ? [skill] token-efficient-languages
    ? sai/commands/implement/coordinator.md  (47.8k)
      ? [skill] budget-executor
      ? [skill] budget-explorer
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/test-execution.md  (15.5k)
      ? sai/policies/finding-state.md  (3.5k)
      ? sai/policies/incremental-review.md  (4.4k)
      ? sai/policies/worker-report-transport.md  (12.0k)
        ? sai/policies/worker-report-author.md  (3.2k)
        ? sai/policies/worker-report-budget.md  (5.4k)
      ? sai/policies/artifact-review-contract.md  (4.8k)
      ? sai/orchestration/workers/bindings/green-worker.md  (3.4k)
      ? sai/commands/implement/proof.md  (3.3k)
      ? sai/orchestration/workers/bindings/red-worker.md  (3.4k)
      ? sai/policies/inherent-risk.md  (5.2k)
      ? sai/policies/sai-learnings-format.md  (7.9k)
      ? sai/policies/decision-record-creation.md  (5.0k)
    ? sai/commands/build/expert-checkpoint.md  (12.9k)
      ? sai/orchestration/workers/bindings/review-worker.md  (3.4k)
    ? sai/policies/change-telemetry.md  (4.8k)
    ? sai/commands/build/publication.md  (5.6k)
```

```mermaid
flowchart LR
    N0["commands/sai-build.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/build/coordinator.md (15.7k)<br/>build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N6["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N7["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N8["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N9["🔗 safe-operations skill"]
        N10["🔗 policies/publication-answer.md (2.9k)<br/>publication choice and target authorization"]
        N11["policies/expert.md (10.7k)<br/>expert checkpoint"]
        N12["🔗 orchestration/workers/bindings/expert-worker.md (3.4k)<br/>binding: creates sai-expert-worker"]
        N13["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
        N14["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N15["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N16["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N17["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N18["policies/question-rounds.md (2.2k)"]
        N19["policies/question-context.md (2.0k)<br/>question shape"]
        N20["policies/remember.md (2.8k)<br/>standing session rules"]
        N21["🔗 token-efficient-languages skill"]
        N22["🔗 commands/implement/coordinator.md (47.8k)<br/>implement segment"]
        N23["🔗 budget-executor skill"]
        N24["🔗 budget-explorer skill"]
        N25["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N26["policies/test-execution.md (15.5k)<br/>choose, run, classify tests"]
        N27["policies/finding-state.md (3.5k)<br/>open, fixed, excluded findings"]
        N28["policies/incremental-review.md (4.4k)<br/>review passes and deltas"]
        N29["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N30["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N31["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N32["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N33["🔗 orchestration/workers/bindings/green-worker.md (3.4k)<br/>binding: creates sai-3-green-worker"]
        N34["commands/implement/proof.md (3.3k)<br/>worker test runs with execution proof"]
        N35["🔗 orchestration/workers/bindings/red-worker.md (3.4k)<br/>binding: creates sai-3-red-worker"]
        N36["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N37["policies/sai-learnings-format.md (7.9k)<br/>SAI_LEARNINGS.md format"]
        N38["policies/decision-record-creation.md (5.0k)<br/>write ADR and DDR"]
        N39["🔗 commands/build/expert-checkpoint.md (12.9k)<br/>expert and review stages"]
        N40["🔗 orchestration/workers/bindings/review-worker.md (3.4k)<br/>binding: creates sai-4-review-worker"]
        N41["policies/change-telemetry.md (4.8k)<br/>telemetry.md"]
        N42["🔗 commands/build/publication.md (5.6k)<br/>PR publication"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 -.->|"before reading a tool result"| N7
    N2 -.->|"verified ownership conflict"| N8
    N8 -.->|"on demand"| N9
    N2 -.->|"when publication choice or target needs it"| N10
    N2 -.->|"expert agent answer"| N11
    N11 --> N12
    N12 --> N13
    N12 -.->|"subagent operation or report receipt"| N14
    N14 -.->|"progress report to a step machine"| N15
    N15 --> N16
    N12 -.->|"route query answers opencode"| N17
    N2 -.->|"on demand"| N18
    N2 -.->|"on demand"| N19
    N2 -.->|"on demand"| N20
    N20 --> N21
    N2 -.->|"accepted verdict, ownership and answers"| N22
    N22 --> N23
    N22 --> N24
    N22 --> N25
    N22 --> N26
    N22 --> N27
    N22 --> N28
    N22 --> N29
    N29 -.->|"saving a report as a routed worker"| N30
    N29 -.->|"dispatching a budget agent"| N31
    N22 --> N32
    N22 --> N33
    N22 -.->|"first worker run of a step's tests"| N34
    N22 -.->|"a step first needs a test written or corrected"| N35
    N22 -.->|"Close 1, audit finding fixed"| N36
    N22 -.->|"Close 2, a deviation qualifies"| N37
    N22 -.->|"Close 3, invoked directly"| N38
    N2 -.->|"answer auto or ask, stages not handled"| N39
    N39 -.->|"review stage"| N40
    N2 -.->|"after the final commit"| N41
    N2 -.->|"answer yes or draft, build completed"| N42
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N7,N8,N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [implement-segment](../coordinators/implement-segment.md) ·
> [sai-build](../coordinators/sai-build.md) ·
> [build-publication](../shared/build-publication.md) ·
> [implement-ownership](../shared/implement-ownership.md) ·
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

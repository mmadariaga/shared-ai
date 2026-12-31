# `/sai-build`

| | |
|---|---|
| Kind | Command (main session follows the coordinator card) |
| Size | Always loaded: 38.8k; with every on-demand file: 268.6k. |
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

**Prompts:** Always loaded: 34.5k; with every on-demand file: 56.6k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-build.md (0.8k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name build, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> PRE
    PRE["<b>Preamble and § Goal</b><br/>policies/public-chat.md (4.4k) · policies/tool-resolution.md (7.8k) ·<br/>policies/chat-language.md (3.1k)"] --> S
    subgraph ST["build/coordinator.md (18.4k) › § Start"]
        S>"invocation.js build --cwd <project-root><br/>parse flags · refuse unknown options · resolve one change · startable check"]
        S --> TR["policies/tool-results.md (3.2k)<br/>before reading the result"]
        TR --> BAD{"ok?"}
        BAD -->|"ok: false"| END1["message (end, before state, questions, writes, or workers)"]
        BAD -->|"ok: true"| NAME["change_name · publish · expert · unattended · parent_branch"]
    end
    NAME --> WARM["<b>Read and begin warming</b> before ownership and questions<br/>policies/cache-warming.md (19.0k), selective read"] --> NEXT[["🔗 Ownership and answers (section 2)"]]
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

**Prompts:** Always loaded: 18.4k; with every on-demand file: 92.1k.

After acceptance and warming Begin, one read-only inspection verifies ownership
and classifies continuity. It resolves both answer sources unless a conflict
requires explicit discard. The first state write in an ordinary run is the
opening, after the answers and before any implementation work.

```mermaid
flowchart TD
    subgraph BS["build/coordinator.md (18.4k) › § Ownership and continuity"]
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
    subgraph ANS["build/coordinator.md (18.4k) › § Answers"]
        A{"Fresh positive, publication pending,<br/>or matching saved evidence?"}
        A -.->|yes| PA[["🔗 ¶ Publication answer<br/>publication-answer.md (3.4k)<br/>to-pr.js authorization-target for fresh positives and pending questions"]]
        A -->|no| Q
        PA --> Q{"Any question outstanding?"}
        Q -.->|yes| ROUND(["¶ Answer round<br/>question-rounds.md (2.4k) · question-context.md (2.0k) · remember.md (2.8k)<br/>publication, then expert.md (10.0k)<br/>native picker round or interactive text"])
        ROUND -->|unavailable| END
    end
    Q -.->|no| RUN
    ROUND -.->|settled| RUN[["🔗 Load implement/coordinator.md (52.1k)<br/>with change_name and parent_branch"]]
    RUN --> OPEN>"sai-state build-open<br/>Prepare or recover Build and Implement with the held id;<br/>record answers and matching evidence"]
    OPEN -->|failure| END
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class DQ,PA,ROUND,RUN,SAFE lazy
```

Under `--unattended`, `unattended-run.md` loads before the inspection, which
then leaves no question outstanding: the answer round never runs, and a conflict
or a pending escalation stops the run.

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

**Prompts:** Always loaded: 61.0k; with every on-demand file: 61.0k.

Starts at the successful `build-open` of section 2; the start-up questions are drawn there.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-build<br/>build/coordinator.md (18.4k)<br/>build/expert-checkpoint.md (17.4k)<br/>implement/proof.md (3.5k)
    participant T as plan-git.js · plan-proof.js
    box rgba(37,99,235,0.12) Subagents
        participant G as sai-3-green-worker<br/>implement/green-worker.md (3.8k)
        participant R as sai-3-red-worker<br/>implement/red-worker.md (2.3k)
        participant X as sai-expert-worker<br/>expert/worker.md (10.6k)
        participant V as sai-4-review-worker<br/>review/worker.md (4.9k)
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
    opt every answer and stages not handled
        C->>C: product fixed from base..build_head
        alt empty product
            C->>C: expert_checkpoint skipped, dispose kept GREEN
        else product present
            opt answer auto / ask and expert stage not closed
                C->>T: snapshot
                C->>X: expert stage (expert.md (10.0k) § Worker pass)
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
            C->>V: review stage: mode patch from base_sha (whole build)
            V-->>C: patches and findings
            C->>C: findings → pending-findings.md
            loop ≤ 3 counter rounds, while a retirement is disputed
                C->>X: patch answers (expert owner)
                C->>G: patch answers (implementer owner, review-patch-list.md (2.2k))
                X-->>C: accept / retire
                C->>V: counters
                V-->>C: disputes
            end
            C->>U: under ask, a dispute open: keep or revert?
            C->>T: checkpoint (review stage) · expert_checkpoint review when no expert stage ran, done otherwise
        end
    end
    C->>T: checkpoint (decision records) · build_head
    C->>T: snapshot
    C->>C: final verification (full suite once)
    opt failure: code owner corrects
        C->>X: ≤ 3 correction rounds (expert owner, failed tests with proof)
        C->>G: ≤ 3 correction rounds (implementer owner, review-patch-list.md (2.2k))
    end
    C->>T: finalize (squash bound to the verified snapshot) · build_reset
    C->>C: telemetry → publication (pending-findings.md)
    C-->>U: status (state, overrides, warnings) → Next step (archive hint, state and action)
```

| Outcome | Last lines |
|---|---|
| Final verification passed, final commit made or empty | Archive hint `/sai-archive {name} (--unattended)` (push confirmed) or `/sai-archive {name} --push no (--unattended)`, one command with the inert marker, then `Build ok: <action>.` or `Build ok with warnings: <action>.` |
| Final verification still fails after the code owner's last round | `stopped`, failing check, temporary commits, retry `/sai-build {name}` (under `no`: fix it, or `--expert auto`) |
| Segment 1 failed, stopped, or blocked | `stopped`, cause, any overrides and warnings; `Build stopped: <recovery action>.` |

> **Links:** [`/sai-build` coordinator](../coordinators/sai-build.md) ·
> [implement segment](../coordinators/implement-segment.md) ·
> [sai-3-green-worker](../workers/sai-3-green-worker.md) ·
> [sai-3-red-worker](../workers/sai-3-red-worker.md) ·
> [sai-4-review-worker](../workers/sai-4-review-worker.md) ·
> [sai-expert-worker](../workers/sai-expert-worker.md) ·
> [budget-executor](../workers/budget-executor.md) ·
> [build publication](../shared/build-publication.md)

## Load tree

Root: `commands/claude/sai-build.md`, installed as `commands/sai-build.md`. Always loaded: 38.8k; with every on-demand file: 268.6k.

Raw `fetch.js` output:

```text
graph: 1 entries, 43 nodes, 40 conditional, 5 skills, 0 unresolved, 268.6k chars
commands/sai-build.md  (0.8k)
  [skill] fetch
  sai/commands/build/coordinator.md  (18.4k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/chat-language.md  (3.1k)
    ? sai/policies/tool-results.md  (3.2k)
    ? sai/policies/unattended-run.md  (4.3k)
    ? sai/policies/implement-ownership.md  (1.1k)
      ? [skill] safe-operations
    ? sai/policies/publication-answer.md  (3.4k)
    ? sai/policies/expert.md  (10.0k)
      ? sai/orchestration/workers/bindings/expert-worker.md  (1.8k)
        ? sai/policies/subagent-coordinator.md  (10.2k)
          ? sai/policies/stage-machine-steps.md  (3.6k)
            ? sai/policies/stage-machine.md  (5.9k)
        ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/policies/question-rounds.md  (2.4k)
    ? sai/policies/question-context.md  (2.0k)
    ? sai/policies/remember.md  (2.8k)
      ? [skill] token-efficient-languages
    ? sai/commands/implement/coordinator.md  (52.1k)
      ? [skill] budget-executor
      ? [skill] budget-explorer
      ? sai/policies/obstacle-escalation.md  (6.4k)
      ? sai/policies/test-execution.md  (16.8k)
      ? sai/policies/finding-state.md  (3.4k)
      ? sai/policies/incremental-review.md  (4.5k)
      ? sai/policies/artifact-review-contract.md  (4.8k)
      ? sai/policies/context-rotation.md  (3.9k)
      ? sai/orchestration/workers/bindings/green-worker.md  (1.8k)
      ? sai/commands/implement/proof.md  (3.5k)
      ? sai/orchestration/workers/bindings/red-worker.md  (1.8k)
      ? sai/policies/inherent-risk.md  (5.2k)
      ? sai/policies/sai-learnings-format.md  (6.9k)
      ? sai/policies/decision-record-creation.md  (5.1k)
    ? sai/commands/build/expert-checkpoint.md  (17.4k)
      ? sai/orchestration/workers/bindings/review-worker.md  (1.8k)
    ? sai/policies/change-telemetry.md  (3.8k)
    ? sai/commands/build/archive.md  (5.2k)
      ? sai/policies/foreign-index-preservation.md  (2.9k)
      ? sai/commands/archive/archive-commit-gate.instructions.md  (3.3k)
      ? sai/policies/no-commit-guard.md  (11.0k)
      ? sai/orchestration/workers/bindings/archive-worker.md  (1.8k)
    ? sai/commands/build/publication.md  (5.3k)
    ? sai/policies/implementation-closing-report.md  (5.3k)
```

```mermaid
flowchart LR
    N0["commands/sai-build.md (0.8k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["🔗 commands/build/coordinator.md (18.4k)<br/>build card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N5["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N6["policies/tool-source.md (1.6k)"]
        N7["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N8["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N9["policies/unattended-run.md (4.3k)"]
        N10["🔗 policies/implement-ownership.md (1.1k)<br/>verified Build and Deep Review ownership conflict"]
        N11["🔗 safe-operations skill"]
        N12["🔗 policies/publication-answer.md (3.4k)<br/>publication choice and target authorization"]
        N13["policies/expert.md (10.0k)<br/>expert checkpoint"]
        N14["🔗 orchestration/workers/bindings/expert-worker.md (1.8k)<br/>binding: creates sai-expert-worker"]
        N15["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
        N16["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N17["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N18["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N19["policies/question-rounds.md (2.4k)"]
        N20["policies/question-context.md (2.0k)<br/>question shape"]
        N21["policies/remember.md (2.8k)<br/>standing session rules"]
        N22["🔗 token-efficient-languages skill"]
        N23["🔗 commands/implement/coordinator.md (52.1k)<br/>implement segment"]
        N24["🔗 budget-executor skill"]
        N25["🔗 budget-explorer skill"]
        N26["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N27["policies/test-execution.md (16.8k)<br/>choose, run, classify tests"]
        N28["policies/finding-state.md (3.4k)<br/>open, fixed, excluded findings"]
        N29["policies/incremental-review.md (4.5k)<br/>review passes and deltas"]
        N30["policies/artifact-review-contract.md (4.8k)<br/>finding shape"]
        N31["policies/context-rotation.md (3.9k)"]
        N32["🔗 orchestration/workers/bindings/green-worker.md (1.8k)<br/>binding: creates sai-3-green-worker"]
        N33["commands/implement/proof.md (3.5k)<br/>worker test runs with execution proof"]
        N34["🔗 orchestration/workers/bindings/red-worker.md (1.8k)<br/>binding: creates sai-3-red-worker"]
        N35["policies/inherent-risk.md (5.2k)<br/>inherent-risk ratings"]
        N36["policies/sai-learnings-format.md (6.9k)<br/>SAI_LEARNINGS.md format"]
        N37["policies/decision-record-creation.md (5.1k)<br/>write ADR and DDR"]
        N38["🔗 commands/build/expert-checkpoint.md (17.4k)<br/>expert and review stages"]
        N39["🔗 orchestration/workers/bindings/review-worker.md (1.8k)<br/>binding: creates sai-4-review-worker"]
        N40["policies/change-telemetry.md (3.8k)<br/>telemetry.md"]
        N41["commands/build/archive.md (5.2k)"]
        N42["policies/foreign-index-preservation.md (2.9k)<br/>keep foreign staged entries"]
        N43["commands/archive/archive-commit-gate.instructions.md (3.3k)<br/>post-archive commit gate"]
        N44["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N45["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
        N46["🔗 commands/build/publication.md (5.3k)<br/>PR publication"]
        N47["policies/implementation-closing-report.md (5.3k)<br/>closing report format"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N4 --> N6
    N2 --> N7
    N2 -.->|"before reading a tool result"| N8
    N2 -.->|"on demand"| N9
    N2 -.->|"verified ownership conflict"| N10
    N10 -.->|"on demand"| N11
    N2 -.->|"when publication choice or target needs it"| N12
    N2 -.->|"expert agent answer"| N13
    N13 --> N14
    N14 --> N15
    N15 -.->|"progress report to a step machine"| N16
    N16 --> N17
    N14 -.->|"route query answers opencode"| N18
    N2 -.->|"on demand"| N19
    N2 -.->|"on demand"| N20
    N2 -.->|"on demand"| N21
    N21 --> N22
    N2 -.->|"accepted verdict, ownership and answers"| N23
    N23 --> N24
    N23 --> N25
    N23 --> N26
    N23 --> N27
    N23 --> N28
    N23 --> N29
    N23 --> N30
    N23 --> N31
    N23 --> N32
    N23 -.->|"first worker run of a step's tests"| N33
    N23 -.->|"a step first needs a test written or corrected"| N34
    N23 -.->|"Close 1, audit finding fixed"| N35
    N23 -.->|"Close 2, a deviation qualifies"| N36
    N23 -.->|"Close 3, invoked directly"| N37
    N2 -.->|"every answer, stages not handled"| N38
    N38 -.->|"review stage"| N39
    N2 -.->|"after the final commit"| N40
    N2 -.->|"on demand"| N41
    N41 -.->|"on demand"| N42
    N41 -.->|"on demand"| N43
    N41 -.->|"on demand"| N44
    N41 -.->|"on demand"| N45
    N2 -.->|"answer yes or draft, build completed"| N46
    N2 -.->|"on demand"| N47
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N8,N9,N10,N11,N12,N13,N14,N15,N16,N17,N18,N19,N20,N21,N22,N23,N24,N25,N26,N27,N28,N29,N30,N31,N32,N33,N34,N35,N36,N37,N38,N39,N40,N41,N42,N43,N44,N45,N46,N47 lazy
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
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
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

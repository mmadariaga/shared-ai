# `/sai-archive`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 115.0k; with every on-demand file: 177.5k. |
| Wrappers | `commands/claude/sai-archive.md`, `commands/opencode/sai-archive.md` |
| Card | `sai/commands/archive/coordinator.md` (only this command loads it) |
| Satellites | `sai/commands/archive/instructions.md`, `retirement-declaration.md`, `archive-commit-gate.instructions.md` |
| Workers | [`sai-archive-worker`](../workers/sai-archive-worker.md) (commit message), [`sai-backfill-worker`](../workers/sai-backfill-worker.md) (delta header fix, once per run) |
| State | conversation only: no `sai-state` session; `fast_track_active`, the push answer, `archive_content_fix_attempted`, and the attempts per obstacle (`worker`, `plan`) kept in the conversation |
| User page | [`docs/commands/sai-archive.md`](../../../commands/sai-archive.md) |

## Role

Archives one completed change. `archive-plan.js` computes the whole plan (CORE
gate, delta-sync summary, retired capabilities, destination, owned staging
paths, commit lines) and the coordinator runs it itself: no worker computes a
plan. On the ordinary route the coordinator owns every mutation (retirement
declaration, `openspec archive <name> --yes --json`, staging, commit, push) and
creates a worker only for a commit message the gate needs, or for one delta
header fix. The Direct Build (unattended) route of the same card belongs to the
Direct Build coordinator, which validates the plan and has the archive worker
execute it.

## 1. Invocation and Start

**Prompts:** Always loaded: 26.2k; with every on-demand file: 26.2k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-archive.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name archive, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> CL
    subgraph ST["archive/coordinator.md (18.5k)"]
        CL["¶ Chat language<br/>project-settings.js get explore.chatPublicLanguage"]
        CL --> S1{"§ Start › 1. Argument parse<br/>--push yes or no · --fast-track"}
        S1 -->|"bad --push value"| E1["Cannot start /sai-archive: --push takes yes or no. (end)"]
        S1 -->|"--fast-track"| FT["&gt; FAST-TRACK MODE ACTIVE<br/>fast_track_active = true"]
        S1 --> S2
        FT --> S2["2. Change resolution<br/>change-picker.md (4.6k) (on its stops: stop text, end)"]
        S2 --> S3>"3. Plan<br/>archive-plan.js plan &lt;name&gt; --json"]
    end
    S3 --> PI
    subgraph IN["archive/instructions.md (2.5k)"]
        PI{"§ Refusal / § The plan"}
    end
    PI -->|"exit 1: refusal"| E2["Print summary verbatim<br/>(core-missing, collision, scenario-dropped, …) end"]
    PI -->|"exit 2"| OB["Obstacle plan (3 attempts)"]
    PI -->|"exit 0: plan"| RL["Print report_lines verbatim"]
    RL --> OR[["🔗 § Ordinary route (section 2)"]]
```

Start steps 4 and 5 (report directory, guard window, worker creation) run only
when the first worker is about to be created: the commit-message worker of the
gate or the correction `sai-backfill-worker`. A run whose gate commits nothing
and whose CLI archive succeeds at once creates no worker.

> **Links:** [fetch](../skills/fetch.md) ·
> [section 2](#2-ordinary-route)

## 2. Ordinary route

**Prompts:** Always loaded: 24.2k; with every on-demand file: 28.6k.

```mermaid
flowchart TD
    subgraph ORD["archive/coordinator.md (18.5k) › § The run › § Ordinary route"]
        PA{"¶ Push answer<br/>push destination?"}
        PA -->|"none: detached HEAD, no upstream and no origin"| PN["Ask nothing, push nothing (reason kept)"]
        PA -->|"destination, no --push"| SET{"archive.pushAfterRun"}
        SET -->|"no"| NO["answer no"]
        SET -->|"yes (upstream or change branch)"| YES["answer yes"]
        SET -->|"ask, absent, invalid, or yes on a<br/>non-change branch with no upstream"| PQ(["Push {branch} to {destination} when this archive ends?<br/>Push the branch / Do not push"])
        PA -->|"--push yes or no"| HELD["answer held"]
        PN & NO & YES & PQ & HELD --> RD{"¶ Retirement declaration<br/>retirement.declaration = write?"}
        RD -->|yes| WR["retirement-declaration.md (5.7k) § Write<br/>(a failed re-parse stops before the CLI archive)"]
        RD -->|no| CLI
        WR --> CLI>"¶ CLI archive<br/>openspec archive &lt;name&gt; --yes --json"]
        CLI -->|failure| CF{"Classify"}
        CF -->|"¶ Every other failure"| STOP["Report the exact error, stop"]
        CF -->|"¶ Content failure with a cited header<br/>(once per run)"| FIX["🔗 Create sai-backfill-worker (backfill-worker binding)<br/>--fix-delta-headers &lt;name&gt; + CLI error + cited headers"]
        FIX --> CHK>"receive --command backfill → corrected_specs<br/>check-delta-headers.js on an OS-temp copy"]
        CHK -->|pass| RE["Write the corrected specs<br/>plan again · retry the CLI archive once"]
        CHK -->|"second failure"| STOP
        RE --> CLI
        CLI -->|success| GATE[["🔗 ¶ Post-archive commit gate (section 3)<br/>archive-commit-gate.instructions.md (4.4k)"]]
        GATE --> PUSH{"¶ Push<br/>answer yes, destination, and a commit executed?"}
        PUSH -->|yes| GP>"git push, or git push -u origin &lt;branch&gt;<br/>(never --force or --no-verify)"]
        PUSH -->|no| SKIP["Push nothing (outcome kept for the summary)"]
    end
    GP & SKIP --> CLOSE[["🔗 § Close (section 5)"]]
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class FIX lazysub
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class GATE lazy
```

The plan runs again after every content correction and before the retry: a new
refusal prints and stops. A failed push is a planned stop of the push alone: the
archive and the commit stand, and the summary carries the error and the command
to retry. `--fast-track` neither skips the push question nor answers it.

> **Links:** [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [section 3](#3-post-archive-commit-gate) ·
> [section 5](#5-obstacles-and-close)

## 3. Post-archive commit gate

**Prompts:** Always loaded: 0.0k; with every on-demand file: 4.4k.

```mermaid
flowchart TD
    subgraph GT["archive/archive-commit-gate.instructions.md (4.4k)"]
        SK{"§ Skip rule<br/>git status shows changes?"}
        SK -->|no| NONE["Skip the gate: no question, no staging, no commit"]
        SK -->|"yes, fast_track_active"| C1
        SK -->|yes| SEL(["§ Selector<br/>Create a new commit (Recommended) / Amend the latest commit / Do nothing"])
        SEL -->|create| C1["§ Create a new commit<br/>1. git add -A -- &lt;owned_staging_paths&gt;"]
        C1 --> G1{"§ Empty-index guard<br/>git diff --cached --quiet"}
        G1 -->|"exit 0"| EMPTY["[sai-archive] no commit: staging left the index empty"]
        G1 -->|"exit 1"| MSG["🔗 3. Author the message: sai-archive-worker<br/>--archive-commit-message + commit_body_lines + closing_line"]
        MSG --> ORI["4. issue-origin-preservation check (warns, never blocks)"]
        ORI --> CM>"5. git commit -F - with the worker's summary"]
        SEL -->|amend| A1{"§ Amend the latest commit<br/>1. HEAD pushed? git log @{push}..HEAD"}
        A1 -->|"pushed"| AQ(["Warning + secondary confirmation"])
        AQ -->|decline| ADEC["Nothing staged, nothing committed"]
        A1 -->|unpushed| A2
        AQ -->|confirm| A2["2. Stage the archive paths · 3. empty-index guard"]
        A2 --> A4>"4. git commit --amend (adds the missing closing_line)<br/>no worker"]
        SEL -->|"do nothing"| DN["§ Do nothing"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class MSG subagent
    style GT stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

The gate file is a `Fetch?` of the ordinary route, loaded after the CLI archive
succeeded. The selection is this invocation's commit authorization; no other
question follows. The worker is created here (Start steps 4 and 5) only when
none is alive; it reads `git diff --cached` and returns the full message as its
`summary`.

> **Links:** [sai-archive-worker](../workers/sai-archive-worker.md)

## 4. The run: worker exchange and Direct Build route

**Prompts:** Always loaded: 45.5k; with every on-demand file: 45.5k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-archive<br/>archive/coordinator.md (18.5k)
    box rgba(37,99,235,0.12) Subagents
        participant A as sai-archive-worker<br/>archive/worker.md (12.4k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (14.6k)
    end
    opt content failure with a cited header (once)
        C->>C: subagent-reports.js open · guard snapshot
        C->>B: create: --report-dir, --fix-delta-headers <name>, CLI error, headers · watch launched
        B-->>C: {path, sha256} (corrected_specs)
        C->>C: guard verify · receive --command backfill · check · retry CLI
    end
    opt gate creates a commit
        C->>A: create (when none is alive): --report-dir, --archive-commit-message <name>, message lines
        A-->>C: {path, sha256} (summary = the message)
        C->>C: guard verify · receive --command archive · git commit -F -
    end
    C->>C: dispose workers + stop the watch (one batch) · subagent-reports.js close
    C-->>U: summary + push outcome + Archive done.
```

The binding's **§ Coordinator cycle** (one watch per report directory, kept
until the dispose) and **¶ Guard** apply to every worker stretch: the
coordinator's own CLI archive, staging, and commit run between guard windows,
never inside one. **§ Direct Build (unattended) route** is not run by this
command: the [Direct Build coordinator](../coordinators/explore-direct-build.md)
(its Steps 7 and 8) runs the plan, validates it, and creates the
`sai-archive-worker` with a closed `--direct-build-execute` order; that route
gets neither the push question nor `--push`.

> **Links:** [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [Direct Build coordinator](../coordinators/explore-direct-build.md)

## 5. Obstacles and close

Obstacles follow `obstacle-escalation.md` with a budget of 3 attempts, kept in
the conversation: `worker` (an invalid or missing report, silence, drift)
and `plan` (`archive-plan.js` exit 2). A first invalid report goes back to the
same worker; a second consecutive one replaces it with a hand-over that never
replays an executed order. The correction backfill worker is never replaced: its
second failure stops the run. A plan refusal, every CLI archive stop, the gate
outcomes, a failed push, and the change-picker stops are planned stops, not
obstacles.

| Outcome | Last lines |
|---|---|
| Archive moved | Summary (destination, synced main specs, retired capabilities, gate outcome, push outcome: pushed, not requested, not applicable with its reason, or failed with the retry command), then `Archive done.` |
| Plan refused, CLI archive stopped, change-picker stop, user stop | Stop text or summary, no completion literal, no mutation |

## Load tree

Root: `commands/claude/sai-archive.md`, installed as `commands/sai-archive.md`. Always loaded: 115.0k; with every on-demand file: 177.5k.

Raw `fetch.js` output:

```text
graph: 1 entries, 29 nodes, 11 conditional, 3 skills, 0 unresolved, 177.5k chars
commands/sai-archive.md  (0.6k)
  [skill] fetch
  sai/commands/archive/coordinator.md  (18.5k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.8k)
    sai/policies/worker-report-transport.md  (12.0k)
      ? sai/policies/worker-report-author.md  (3.2k)
      ? sai/policies/worker-report-budget.md  (5.4k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/commands/archive/instructions.md  (2.5k)
      sai/policies/issue-origin-preservation.md  (3.7k)
        ? sai/policies/stage-machine-documents.md  (4.3k)
    sai/commands/archive/retirement-declaration.md  (5.7k)
      sai/policies/command-execution.md  (5.1k)
    sai/policies/scenario-preservation.md  (3.2k)
    sai/policies/no-commit-guard.md  (11.0k)
    sai/policies/chat-language.md  (3.0k)
    sai/policies/change-picker.md  (4.6k)
    sai/orchestration/workers/bindings/archive-worker.md  (3.4k)
      sai/policies/worker-lifecycle.md  (17.5k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/tool-results.md  (3.0k)
    ? sai/orchestration/workers/bindings/backfill-worker.md  (3.4k)
      ? sai/policies/worker-report-receiver.md  (20.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
      ? sai/policies/opencode-dispatch.md  (7.3k)
    ? sai/commands/archive/archive-commit-gate.instructions.md  (4.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-archive.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/archive/coordinator.md (18.5k)<br/>archive card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.8k)<br/>--note on tool calls"]
        N9["policies/worker-report-transport.md (12.0k)<br/>report file + hash transport"]
        N12["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N13["commands/archive/instructions.md (2.5k)<br/>archive plan tool"]
        N14["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N16["commands/archive/retirement-declaration.md (5.7k)<br/>retirement declaration"]
        N17["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N18["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N19["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N20["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N21["policies/change-picker.md (4.6k)<br/>resolve the change name"]
        N22["🔗 orchestration/workers/bindings/archive-worker.md (3.4k)<br/>binding: creates sai-archive-worker"]
        N23["policies/worker-lifecycle.md (17.5k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/worker-report-author.md (3.2k)<br/>worker side of reports"]
        N11["policies/worker-report-budget.md (5.4k)<br/>explorer, executor, subagent reports"]
        N15["policies/stage-machine-documents.md (4.3k)<br/>document emit and export"]
        N24["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N25["policies/tool-results.md (3.0k)<br/>meaning of tool outputs"]
        N26["🔗 orchestration/workers/bindings/backfill-worker.md (3.4k)<br/>binding: creates sai-backfill-worker"]
        N27["policies/worker-report-receiver.md (20.2k)<br/>coordinator side of reports"]
        N28["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N29["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N30["policies/opencode-dispatch.md (7.3k)<br/>opencode-routed agents"]
        N31["commands/archive/archive-commit-gate.instructions.md (4.4k)<br/>post-archive commit gate"]
    end
    N0 --> N1
    N0 --> N2
    N2 --> N3
    N2 --> N4
    N4 --> N5
    N2 --> N6
    N2 --> N7
    N7 --> N8
    N2 --> N9
    N9 -.->|"saving a report as a routed worker"| N10
    N9 -.->|"dispatching a budget agent"| N11
    N2 --> N12
    N2 --> N13
    N13 --> N14
    N14 -.->|"document registration, amendment, or export"| N15
    N2 --> N16
    N16 --> N17
    N2 --> N18
    N2 --> N19
    N2 --> N20
    N2 --> N21
    N2 --> N22
    N22 --> N23
    N2 -.->|"before an improvised hand-back"| N24
    N2 -.->|"before reading a tool result"| N25
    N2 -.->|"CLI content failure with a cited header"| N26
    N26 -.->|"subagent operation or report receipt"| N27
    N27 -.->|"progress report to a step machine"| N28
    N28 --> N29
    N26 -.->|"route query answers opencode"| N30
    N2 -.->|"CLI archive succeeded"| N31
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N11,N15,N24,N25,N26,N27,N28,N29,N30,N31 lazy
    style ONDEMAND stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

> **Links:** [fetch](../skills/fetch.md) ·
> [safe-operations](../skills/safe-operations.md) ·
> [token-efficient-languages](../skills/token-efficient-languages.md) ·
> [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md)

## Links

| Node | Page |
|---|---|
| `sai-archive-worker` | [workers/sai-archive-worker.md](../workers/sai-archive-worker.md) |
| `sai-backfill-worker` (delta header fix) | [workers/sai-backfill-worker.md](../workers/sai-backfill-worker.md) |
| Direct Build coordinator (the unattended route) | [coordinators/explore-direct-build.md](../coordinators/explore-direct-build.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-backfill` (hands off to this command) | [commands/sai-backfill.md](sai-backfill.md) |
| `/sai-build` (hands off to this command) | [commands/sai-build.md](sai-build.md) |
| `/sai-commit` (its Step 1 sensitive-file heuristic, cited by the gate's fast-track) | [commands/sai-commit.md](sai-commit.md) |

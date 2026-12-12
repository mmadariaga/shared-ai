# `/sai-archive`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 115.9k; with every on-demand file: 189.3k. |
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

**Prompts:** Always loaded: 28.7k; with every on-demand file: 28.7k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-archive.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name archive, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> CL
    subgraph ST["archive/coordinator.md (19.8k)"]
        CL["¶ Chat language<br/>project-settings.js get explore.chatPublicLanguage"]
        CL --> S1{"§ Start › 1. Argument parse<br/>--push yes or no · --fast-track"}
        S1 -->|"bad --push value"| E1["Cannot start /sai-archive: --push takes yes or no. (end)"]
        S1 -->|"--fast-track"| FT["&gt; FAST-TRACK MODE ACTIVE<br/>fast_track_active = true"]
        S1 --> S2
        FT --> S2["2. Change resolution<br/>change-picker.md (4.6k) (on its stops: stop text, end)"]
        S2 --> S3>"3. Plan<br/>archive-plan.js plan &lt;name&gt; --json"]
    end
    S3 --> PI
    subgraph IN["archive/instructions.md (3.6k)"]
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

**Prompts:** Always loaded: 25.5k; with every on-demand file: 29.9k.

```mermaid
flowchart TD
    subgraph ORD["archive/coordinator.md (19.8k) › § The run › § Ordinary route"]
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

**Prompts:** Always loaded: 47.5k; with every on-demand file: 47.5k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-archive<br/>archive/coordinator.md (19.8k)
    box rgba(37,99,235,0.12) Subagents
        participant A as sai-archive-worker<br/>archive/worker.md (12.7k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (14.9k)
    end
    opt content failure with a cited header (once)
        C->>C: transfer.js open · guard snapshot
        C->>B: ready prompt
        B-->>C: event: ready
        C->>B: --report-dir, --fix-delta-headers <name>, CLI error, headers
        B-->>C: {path, sha256} (corrected_specs)
        C->>C: guard verify · receive --command backfill · check · retry CLI
    end
    opt gate creates a commit
        C->>A: ready prompt (when none is alive)
        A-->>C: event: ready
        C->>A: --report-dir, --archive-commit-message <name>, message lines
        A-->>C: {path, sha256} (summary = the message)
        C->>C: guard verify · receive --command archive · git commit -F -
    end
    C->>C: dispose workers · transfer.js close
    C-->>U: summary + push outcome + Archive done.
```

**§ Undelivered reports** and **¶ Guard** apply to every worker stretch: the
coordinator's own CLI archive, staging, and commit run between guard windows,
never inside one. **§ Direct Build (unattended) route** is not run by this
command: the [Direct Build coordinator](../coordinators/explore-direct-build.md)
(its Steps 7 and 8) runs the plan, validates it, and continues the
`sai-archive-worker` with a closed `--direct-build-execute` order; that route
gets neither the push question nor `--push`.

> **Links:** [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [Direct Build coordinator](../coordinators/explore-direct-build.md)

## 5. Obstacles and close

Obstacles follow `obstacle-escalation.md` with a budget of 3 attempts, kept in
the conversation: `worker` (no ready, an invalid or missing report, silence,
drift) and `plan` (`archive-plan.js` exit 2). A first invalid report goes back
to the same worker; a second consecutive one replaces it with a hand-over that
never replays an executed order. A plan refusal, every CLI archive stop, the gate
outcomes, a failed push, and the change-picker stops are planned stops, not
obstacles.

| Outcome | Last lines |
|---|---|
| Archive moved | Summary (destination, synced main specs, retired capabilities, gate outcome, push outcome: pushed, not requested, not applicable with its reason, or failed with the retry command), then `Archive done.` |
| Plan refused, CLI archive stopped, change-picker stop, user stop | Stop text or summary, no completion literal, no mutation |

## Load tree

Root: `commands/claude/sai-archive.md`, installed as `commands/sai-archive.md`. Always loaded: 115.9k; with every on-demand file: 189.3k.

Raw `fetch.js` output:

```text
graph: 1 entries, 29 nodes, 11 conditional, 3 skills, 0 unresolved, 189.5k chars
commands/sai-archive.md  (0.6k)
  [skill] fetch
  sai/commands/archive/coordinator.md  (19.8k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.7k)
      sai/policies/tool-call-notes.md  (2.7k)
    sai/policies/worker-report-transport.md  (11.7k)
      ? sai/policies/stage-machine-steps.md  (5.6k)
        ? sai/policies/stage-machine.md  (12.7k)
      ? sai/policies/worker-report-author.md  (2.6k)
      ? sai/policies/worker-report-receiver.md  (18.9k)
      ? sai/policies/worker-report-budget.md  (5.2k)
    sai/policies/obstacle-escalation.md  (6.4k)
    sai/commands/archive/instructions.md  (3.6k)
      sai/policies/issue-origin-preservation.md  (3.7k)
        ? sai/policies/stage-machine-documents.md  (10.0k)
    sai/commands/archive/retirement-declaration.md  (5.7k)
      sai/policies/command-execution.md  (5.1k)
    sai/policies/scenario-preservation.md  (3.2k)
    sai/policies/no-commit-guard.md  (11.2k)
    sai/policies/chat-language.md  (3.0k)
    sai/policies/change-picker.md  (4.6k)
    sai/orchestration/workers/bindings/archive-worker.md  (2.6k)
      sai/policies/worker-lifecycle.md  (17.1k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/tool-results.md  (2.9k)
    ? sai/orchestration/workers/bindings/backfill-worker.md  (2.6k)
      ? sai/policies/opencode-dispatch.md  (6.7k)
    ? sai/commands/archive/archive-commit-gate.instructions.md  (4.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-archive.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/archive/coordinator.md (19.8k)<br/>archive card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.7k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/worker-report-transport.md (11.7k)<br/>report file + hash transport"]
        N15["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
        N16["commands/archive/instructions.md (3.6k)<br/>archive plan tool"]
        N17["policies/issue-origin-preservation.md (3.7k)<br/>Backlog and Explore origin"]
        N19["commands/archive/retirement-declaration.md (5.7k)<br/>retirement declaration"]
        N20["policies/command-execution.md (5.1k)<br/>command mutation points"]
        N21["policies/scenario-preservation.md (3.2k)<br/>MODIFIED scenario completeness"]
        N22["policies/no-commit-guard.md (11.2k)<br/>HEAD-immobility guard"]
        N23["policies/chat-language.md (3.0k)<br/>chat language read and hand-off"]
        N24["policies/change-picker.md (4.6k)<br/>resolve the change name"]
        N25["🔗 orchestration/workers/bindings/archive-worker.md (2.6k)<br/>binding: creates sai-archive-worker"]
        N26["policies/worker-lifecycle.md (17.1k)<br/>dispose workers and helpers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N10["policies/stage-machine-steps.md (5.6k)<br/>step machines"]
        N11["policies/stage-machine.md (12.7k)<br/>sai-state store and verbs"]
        N12["policies/worker-report-author.md (2.6k)<br/>worker side of reports"]
        N13["policies/worker-report-receiver.md (18.9k)<br/>coordinator side of reports"]
        N14["policies/worker-report-budget.md (5.2k)<br/>explorer, executor, subagent reports"]
        N18["policies/stage-machine-documents.md (10.0k)<br/>document emit and export"]
        N27["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N28["policies/tool-results.md (2.9k)<br/>meaning of tool outputs"]
        N29["🔗 orchestration/workers/bindings/backfill-worker.md (2.6k)<br/>binding: creates sai-backfill-worker"]
        N30["policies/opencode-dispatch.md (6.7k)<br/>opencode-routed agents"]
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
    N9 -.->|"progress report to a step machine"| N10
    N10 --> N11
    N9 -.->|"saving a report as a routed worker"| N12
    N9 -.->|"subagent operation or report receipt"| N13
    N9 -.->|"dispatching a budget agent"| N14
    N2 --> N15
    N2 --> N16
    N16 --> N17
    N17 -.->|"document registration, amendment, or export"| N18
    N2 --> N19
    N19 --> N20
    N2 --> N21
    N2 --> N22
    N2 --> N23
    N2 --> N24
    N2 --> N25
    N25 --> N26
    N2 -.->|"before an improvised hand-back"| N27
    N2 -.->|"before reading a tool result"| N28
    N2 -.->|"CLI content failure with a cited header"| N29
    N29 -.->|"route query answers opencode"| N30
    N2 -.->|"CLI archive succeeded"| N31
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N10,N11,N12,N13,N14,N18,N27,N28,N29,N30,N31 lazy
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

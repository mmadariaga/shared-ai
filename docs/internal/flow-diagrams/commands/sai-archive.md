# `/sai-archive`

| | |
|---|---|
| Kind | Command (main session follows its coordinator card) |
| Size | Always loaded: 54.6k; with every on-demand file: 101.0k. |
| Wrappers | `commands/claude/sai-archive.md`, `commands/opencode/sai-archive.md` |
| Card | `sai/commands/archive/coordinator.md` (only this command loads it) |
| Satellites | `sai/commands/archive/archive-commit-gate.instructions.md` |
| Workers | [`sai-archive-worker`](../workers/sai-archive-worker.md) (commit message), [`sai-backfill-worker`](../workers/sai-backfill-worker.md) (delta header fix, once per run) |
| Tool | `sai/tools/archive-plan.js` (`args`, `plan`, `push`, `declare`, `correct`, `stage`, `origin`; each contract in its `--help`) |
| State | conversation only: no `sai-state` session; `fast_track_active`, the push answer, `archive_content_fix_attempted`, and the attempts per obstacle (`worker`, `plan`) kept in the conversation |
| User page | [`docs/commands/sai-archive.md`](../../../commands/sai-archive.md) |

## Role

Archives one completed change. `archive-plan.js` computes the whole plan (CORE
gate, delta-sync summary, retired capabilities, destination, owned staging
paths, commit lines) and runs the fixed sequences around it (argument parse,
push decision, retirement declaration, content correction, staging, origin
check); the coordinator runs every call itself, and no worker computes a plan.
The coordinator owns every mutation (retirement declaration,
`openspec archive <name> --yes --json`, staging, commit, push) and creates a
worker only for a commit message the gate needs, or for one delta header fix.
The Direct Build coordinator drives the archive worker from its own Steps 7–8
and never loads this card.

## 1. Invocation and Start

**Prompts:** Always loaded: 16.1k; with every on-demand file: 16.1k.

```mermaid
flowchart TD
    subgraph WR["commands/{harness}/sai-archive.md (0.6k)"]
        W["<b>Wrapper</b><br/>InvocationEnvelope: command_name archive, arguments_value"]
    end
    W --> F[["🔗 fetch skill"]] --> CL
    subgraph ST["archive/coordinator.md (10.9k)"]
        CL["¶ Chat language<br/>project-settings.js get explore.chatPublicLanguage"]
        CL --> S1>"§ Start › 1. Argument parse<br/>archive-plan.js args --arguments '…'"]
        S1 -->|"exit 1: push-value,<br/>or change-name-missing under --unattended"| E1["Print summary (end, nothing written)"]
        S1 -->|"exit 0"| FT["Print notice_lines (&gt; FAST-TRACK MODE ACTIVE when --fast-track)<br/>hold push · fast_track_active · unattended · request"]
        FT --> S2["2. Change resolution<br/>change-picker.md (4.6k) (on its stops: stop text, end)<br/>under --unattended: the given name, no picker"]
        S2 --> S3>"3. Plan<br/>archive-plan.js plan &lt;name&gt; --json --output &lt;temp plan file&gt;"]
        S3 -->|"exit 1: refusal"| E2["Print summary verbatim<br/>(core-missing, collision, scenario-dropped, …) end"]
        S3 -->|"exit 2"| OB["Obstacle plan (3 attempts)"]
        S3 -->|"exit 0: plan"| RL["Print report_lines verbatim"]
    end
    RL --> OR[["🔗 § Ordinary route (section 2)"]]
```

The refusal reasons are listed in `archive-plan.js plan --help`. Start steps 4
and 5 (guard window, report directory, worker creation) run only when the first
worker is about to be created: the commit-message worker of the gate or the
correction `sai-backfill-worker`; `no-commit-guard.md` loads then. A run whose
gate commits nothing and whose CLI archive succeeds at once creates no worker
and never loads the guard policy. `obstacle-escalation.md` loads at the first
obstacle, permission denial, or force majeure.

> **Links:** [fetch](../skills/fetch.md) ·
> [section 2](#2-ordinary-route)

## 2. Ordinary route

**Prompts:** Always loaded: 10.9k; with every on-demand file: 14.2k.

```mermaid
flowchart TD
    subgraph ORD["archive/coordinator.md (10.9k) › § The run › § Ordinary route"]
        PA>"¶ Push answer<br/>archive-plan.js push [--push yes|no] [--unattended]"]
        PA -->|"answer none: detached HEAD, no upstream and no origin"| PN["Ask nothing, push nothing (reason kept)"]
        PA -->|"answer yes or no"| HELD["answer settled (--push, archive.pushAfterRun,<br/>or the --unattended default)"]
        PA -->|"answer ask"| PQ(["Context, then: Push {branch} to {destination} when this archive ends?<br/>Push the branch / Do not push"])
        PN & HELD & PQ --> RD{"¶ Retirement declaration<br/>retirement.declaration = write?"}
        RD -->|yes| WR>"archive-plan.js declare &lt;name&gt;<br/>(exit 1 stops before the CLI archive)"]
        RD -->|no| CLI
        WR --> CLI>"¶ CLI archive<br/>openspec archive &lt;name&gt; --yes --json"]
        CLI -->|failure| CF{"Classify"}
        CF -->|"¶ Every other failure"| STOP["Report the exact error, stop"]
        CF -->|"¶ Content failure with a cited header<br/>(once per run)"| FIX["🔗 Create sai-backfill-worker (backfill-worker binding)<br/>--fix-delta-headers &lt;name&gt; + CLI error + cited headers"]
        FIX --> CHK>"receive --command backfill<br/>archive-plan.js correct &lt;name&gt; --report &lt;report&gt;<br/>(temp-copy check, write, plan again)"]
        CHK -->|"exit 0"| RE["Retry the CLI archive once"]
        CHK -->|"exit 1, or a second failure"| STOP
        RE --> CLI
        CLI -->|success| GATE[["🔗 ¶ Post-archive commit gate (section 3)<br/>archive-commit-gate.instructions.md (3.3k)"]]
        GATE --> PUSH{"¶ Push<br/>answer yes, destination, and a commit executed?"}
        PUSH -->|yes| GP>"push_argv: git push, or git push -u origin &lt;branch&gt;<br/>(never --force or --no-verify)"]
        PUSH -->|no| SKIP["Push nothing (outcome kept for the summary)"]
    end
    GP & SKIP --> CLOSE[["🔗 § Close (section 5)"]]
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class FIX lazysub
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class GATE lazy
```

The plan's `scenario-dropped` refusal is the archive boundary of scenario
preservation: `correct` computes the plan again after the correction, and a new
refusal prints and stops. A failed push is a planned stop of the push alone: the
archive and the commit stand, and the summary carries the error and the command
to retry. `--fast-track` neither skips the push question nor answers it.

> **Links:** [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [section 3](#3-post-archive-commit-gate) ·
> [section 5](#5-obstacles-and-close)

## 3. Post-archive commit gate

**Prompts:** Always loaded: 0.0k; with every on-demand file: 3.3k.

```mermaid
flowchart TD
    subgraph GT["archive/archive-commit-gate.instructions.md (3.3k)"]
        SK{"§ Skip rule<br/>git status shows changes?"}
        SK -->|no| NONE["Skip the gate: no question, no staging, no commit"]
        SK -->|"yes, fast_track_active or unattended"| C1
        SK -->|yes| SEL(["§ Selector<br/>Create a new commit (Recommended) / Amend the latest commit / Do nothing"])
        SEL -->|create| C1>"§ Create a new commit<br/>1. archive-plan.js stage --plan-file (§ Archive paths)"]
        C1 -->|"empty: true"| EMPTY["[sai-archive] no commit: staging left the index empty"]
        C1 -->|"empty: false"| MSG["🔗 2. Author the message: sai-archive-worker<br/>--archive-commit-message + commit_body_lines + closing_line"]
        MSG --> ORI>"3. archive-plan.js origin --plan-file<br/>(warns, never blocks)"]
        ORI --> CM>"4. git commit -F - with the worker's summary"]
        SEL -->|amend| A1{"§ Amend the latest commit<br/>1. HEAD pushed? git log @{push}..HEAD"}
        A1 -->|"pushed"| AQ(["Warning + secondary confirmation"])
        AQ -->|decline| ADEC["Nothing staged, nothing committed"]
        A1 -->|unpushed| A2
        AQ -->|confirm| A2>"2. archive-plan.js stage --plan-file (empty: as above)"]
        A2 --> A4>"3. git commit --amend (adds the missing closing_line)<br/>no worker"]
        SEL -->|"do nothing"| DN["§ Do nothing"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class MSG subagent
    style GT stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

The gate file is a `Fetch?` of the ordinary route, loaded after the CLI archive
succeeded. `stage` and `origin` read the plan file `plan --output` wrote before
the move. The selection is this invocation's commit authorization; no other
question follows. The worker is created here (Start steps 4 and 5) only when
none is alive; it reads `git diff --cached` and returns the full English message
as its `summary`.

> **Links:** [sai-archive-worker](../workers/sai-archive-worker.md)

## 4. The run: worker exchange

**Prompts:** Always loaded: 18.7k; with every on-demand file: 18.7k.

```mermaid
sequenceDiagram
    actor U as User
    participant C as /sai-archive<br/>archive/coordinator.md (10.9k)
    box rgba(37,99,235,0.12) Subagents
        participant A as sai-archive-worker<br/>archive/worker.md (1.5k)
        participant B as sai-backfill-worker<br/>backfill/worker.md (6.3k)
    end
    opt content failure with a cited header (once)
        C->>C: subagent-reports.js open (its own dir) · guard snapshot
        C->>B: create: --report-dir, --report-file, --fix-delta-headers <name>, CLI error, headers · watch launched
        B-->>C: closing line (corrected_specs in the expected file)
        C->>C: guard verify · receive --command backfill · archive-plan.js correct · retry CLI
    end
    opt gate creates a commit
        C->>A: create (when none is alive): --report-dir, --report-file, --archive-commit-message <name>, message lines
        A-->>C: closing line (summary = the message, in the expected file)
        C->>C: guard verify · receive --command archive · git commit -F -
    end
    C->>C: dispose.js + native stops (one batch, a running watch ends closed) · subagent-reports.js close
    C-->>U: summary + push outcome + Archive done.
```

The coordinator policy's **§ Watch** (one watch per message on the worker's
directory, stopped when its handback is handled) and the guard's **§ Window
pairing** apply to every worker stretch: the coordinator's own CLI archive,
staging, and commit run between guard windows, never inside one. The creation
message carries no `fast_track_active`: it stays coordinator state. Neither
worker returns `needs_input` on this route. The archive card carries no Direct
Build route: the [Direct Build coordinator](../coordinators/direct-build-run.md)
drives the archive worker from its own Steps 7–8 (plan, coverage, a closed
`--direct-build-execute` order) and never loads this card; that route gets
neither the push question nor `--push`.

> **Links:** [sai-archive-worker](../workers/sai-archive-worker.md) ·
> [sai-backfill-worker](../workers/sai-backfill-worker.md) ·
> [Direct Build coordinator](../coordinators/direct-build-run.md)

## 5. Obstacles and close

Obstacles follow `obstacle-escalation.md`, loaded at the first obstacle,
permission denial, or force majeure, with a budget of 3 attempts kept in the
conversation: `worker` and `plan` (`archive-plan.js` exit 2 of any subcommand).
Invalid reports follow `subagent-coordinator.md`; a replacement archive worker
gets a hand-over with the change name, the message lines, and the symptom. The
correction backfill worker is never replaced: its second failure stops the run.
A plan refusal, the `--push` value refusal, a `declare` or `correct` refusal,
every CLI archive stop, the gate outcomes, a failed push, and the change-picker
stops are planned stops, not obstacles. Every live worker is disposed before the
closing text (`subagent-coordinator.md` § Dispose).

| Outcome | Last lines |
|---|---|
| Archive moved | Summary (destination, synced main specs, retired capabilities, gate outcome, push outcome: pushed, not requested, not applicable with its reason, or failed with the retry command), then `Archive done.` |
| Plan refused, CLI archive stopped, change-picker stop, user stop | Stop text or summary, no completion literal, no mutation |

## Load tree

Root: `commands/claude/sai-archive.md`, installed as `commands/sai-archive.md`. Always loaded: 54.6k; with every on-demand file: 101.0k.

Raw `fetch.js` output:

```text
graph: 1 entries, 22 nodes, 10 conditional, 3 skills, 0 unresolved, 101.0k chars
commands/sai-archive.md  (0.6k)
  [skill] fetch
  sai/commands/archive/coordinator.md  (10.9k)
    sai/policies/public-chat.md  (4.4k)
    sai/policies/remember.md  (2.8k)
      [skill] token-efficient-languages
    [skill] safe-operations
    sai/policies/tool-resolution.md  (7.8k)
      sai/policies/tool-call-notes.md  (2.7k)
      sai/policies/tool-source.md  (1.6k)
    sai/policies/command-execution.md  (4.1k)
    sai/policies/chat-language.md  (3.1k)
    sai/policies/change-picker.md  (4.6k)
    sai/orchestration/workers/bindings/archive-worker.md  (1.8k)
      sai/policies/subagent-coordinator.md  (10.2k)
        ? sai/policies/stage-machine-steps.md  (3.6k)
          ? sai/policies/stage-machine.md  (5.9k)
    ? sai/policies/verified-precondition-handback.md  (1.8k)
    ? sai/policies/tool-results.md  (3.2k)
    ? sai/policies/unattended-run.md  (4.3k)
    ? sai/policies/no-commit-guard.md  (11.0k)
    ? sai/orchestration/workers/bindings/backfill-worker.md  (1.8k)
      ? sai/policies/opencode-dispatch.md  (5.1k)
    ? sai/commands/archive/archive-commit-gate.instructions.md  (3.3k)
    ? sai/policies/obstacle-escalation.md  (6.4k)
```

```mermaid
flowchart LR
    N0["commands/sai-archive.md (0.6k)"]
    subgraph ALWAYS["Always loaded"]
        N1["🔗 fetch skill"]
        N2["commands/archive/coordinator.md (10.9k)<br/>archive card"]
        N3["policies/public-chat.md (4.4k)<br/>chat voice and language"]
        N4["policies/remember.md (2.8k)<br/>standing session rules"]
        N5["🔗 token-efficient-languages skill"]
        N6["🔗 safe-operations skill"]
        N7["policies/tool-resolution.md (7.8k)<br/>locate sai/tools copies"]
        N8["policies/tool-call-notes.md (2.7k)<br/>--note on tool calls"]
        N9["policies/tool-source.md (1.6k)"]
        N10["policies/command-execution.md (4.1k)<br/>command mutation points"]
        N11["policies/chat-language.md (3.1k)<br/>chat language read and hand-off"]
        N12["policies/change-picker.md (4.6k)<br/>resolve the change name"]
        N13["🔗 orchestration/workers/bindings/archive-worker.md (1.8k)<br/>binding: creates sai-archive-worker"]
        N14["policies/subagent-coordinator.md (10.2k)<br/>run, receive, and dispose workers"]
    end
    subgraph ONDEMAND["On demand (Fetch?)"]
        N15["policies/stage-machine-steps.md (3.6k)<br/>step machines"]
        N16["policies/stage-machine.md (5.9k)<br/>sai-state store and verbs"]
        N17["policies/verified-precondition-handback.md (1.8k)<br/>no improvised hand-backs"]
        N18["policies/tool-results.md (3.2k)<br/>meaning of tool outputs"]
        N19["policies/unattended-run.md (4.3k)"]
        N20["policies/no-commit-guard.md (11.0k)<br/>HEAD-immobility guard"]
        N21["🔗 orchestration/workers/bindings/backfill-worker.md (1.8k)<br/>binding: creates sai-backfill-worker"]
        N22["policies/opencode-dispatch.md (5.1k)<br/>opencode-routed agents"]
        N23["commands/archive/archive-commit-gate.instructions.md (3.3k)<br/>post-archive commit gate"]
        N24["policies/obstacle-escalation.md (6.4k)<br/>obstacles and escalation"]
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
    N2 --> N12
    N2 --> N13
    N13 --> N14
    N14 -.->|"progress report to a step machine"| N15
    N15 --> N16
    N2 -.->|"before an improvised hand-back"| N17
    N2 -.->|"before reading a tool result"| N18
    N2 -.->|"on demand"| N19
    N2 -.->|"first worker about to be created"| N20
    N2 -.->|"CLI content failure with a cited header"| N21
    N21 -.->|"route query answers opencode"| N22
    N2 -.->|"CLI archive succeeded"| N23
    N2 -.->|"first obstacle, permission denial, or force majeure"| N24
    classDef lazy stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    class N15,N16,N17,N18,N19,N20,N21,N22,N23,N24 lazy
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
| Direct Build coordinator (drives the archive worker itself) | [coordinators/direct-build-run.md](../coordinators/direct-build-run.md) |
| fetch | [skills/fetch.md](../skills/fetch.md) |
| `safe-operations` | [skills/safe-operations.md](../skills/safe-operations.md) |
| `/sai-backfill` (hands off to this command) | [commands/sai-backfill.md](sai-backfill.md) |
| `/sai-build` (hands off to this command) | [commands/sai-build.md](sai-build.md) |

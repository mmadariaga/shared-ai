# Agent ↔ subagent protocol

| | |
|---|---|
| Kind | Architecture: a cross-cutting contract, no Load tree |
| Binding | `sai/orchestration/workers/bindings/{claude,opencode}/standalone-worker-template.md` (§ Create, § Continue, § Stop, § Warming: the harness calls only), materialized per worker (`{phase}-worker.md`); the agent file of each routed worker is materialized from `agents/{claude,opencode}/worker-template.md` (`sai/install-manifest.json` `worker-matrix.templates`) |
| Coordinator side | `sai/policies/subagent-coordinator.md`: § Directory and expected file, § Watch, § Receive, § Invalid reports and hung workers, § Continue, § Dispose, § Budget helpers |
| Worker side | `sai/policies/subagent-worker.md`: § Envelope, § Save and close, § Long commands, § Ping, § Shell hygiene, § Liveness, § Budget agents |
| Report schema | `node sai/tools/worker-report-validator.js validate --help` (closed base schema, role fields per command) |
| Cross-harness routing | `subagent-reports.js open --agent` answers the route of each creation · `sai/policies/opencode-dispatch.md` (Claude Code coordinator → opencode agent) · `sai/policies/claude-dispatch.md` (opencode coordinator → Claude Code worker); tool behavior in each dispatch tool's `--help` |
| Warming | `sai/policies/cache-warming.md` (the switch, the wake and stop literals) |
| Tools | `sai/tools/subagent-reports.js` (subcommands and flags in its `--help`), `dispose.js`, `run-logged.js`, `worker-report-validator.js`, `opencode-dispatch.js`, `claude-dispatch.js` |

## Role

How a coordinator (the main session, or a coordinator subagent such as
one of its segment workers) talks to the subagents it creates. Every routed worker
and every budget agent starts with its task in the creation message, with no
handshake. Each worker has its own **report directory**, and every message names
the **expected file** its answer goes to: the worker saves that file with `put`,
which validates it first, and closes its turn with a closing line. The coordinator
**receives** the file before reading any field, runs one **watch** per message
on the worker's directory, with the expected file as `--path`, and ends every
worker it creates with an unconditional **dispose**. Budget agents use the same named-file transport with no schema and
no watch. Only the dispatcher calls differ per harness. The binding holds those
calls; `subagent-coordinator.md` states the coordinator side once, and each card
adds only its own data (report `--command`, extra envelope lines, run-state
records, hand-overs, dispose points, exceptions).

| Term | Meaning |
|---|---|
| Handle | The identifier of a created worker, held from launch on every route and taken from the creation call or its dispatch tool, never from worker text (section 6). Lives in conversation state, and in the run state where the caller records it (Implement). |
| Report directory | A private directory under the SAI temp root, opened with `subagent-reports.js open` for each worker (a replacement included); every message to the worker starts with it as `--report-dir`. A helper of a worker gets a subdirectory (`open --parent`). |
| Expected file | The file the coordinator names in every message with `--report-file <role>-<n>.json` (`<n>` counts the messages sent into that directory from 1). It holds whatever the worker answers to that message: a progress report or a terminal one. |
| Closing line | The closing message of a subagent's turn: a routed worker's is `Saved <name>.`, a helper's is its text. Either delivers it with `SubagentHandback` when its session offers that tool (on Claude Code, `SendMessage` to the launching agent when that call is refused), else as text. It only signals the end of the turn; the file carries the result. |
| Heartbeat | Activity that proves a worker alive: any new or changed file in its directory, nested helper directories included. `run-logged.js` touches `heartbeat` at start and every 10 minutes while a long command runs; a ping is answered by writing `alive` to it. |
| Watch window | 20 minutes with no activity in the worker's directory: the watch ends with `timeout`. Each message gets a new watch. |
| Delivered | The result of a watch with `--path`: the expected file has stayed unchanged for 60 seconds, so the watch ends `delivered` and stands in for a closing line that never arrived. `receive` still validates the file. |
| Grace | The 5-minute watch that follows a timeout: activity or the worker's closing message means alive, nothing means dead (20 + 5 minutes of inactivity in all). |
| Protocol literal | The wake and stop literals of `cache-warming.md`: never a result. |

## 1. Lifecycle

**Prompts:** Always loaded: 14.4k; with every on-demand file: 14.4k.

The coordinator loads `subagent-coordinator.md` (through the binding); the
worker loads `subagent-worker.md`.

```mermaid
sequenceDiagram
    participant C as Coordinator<br/>policies/subagent-coordinator.md (10.2k)
    participant T as subagent-reports.js
    box rgba(37,99,235,0.12) Subagents
        participant W as Routed worker<br/>policies/subagent-worker.md (4.2k)
    end
    C->>T: open --harness --agent --cwd → report dir of this worker + its route (notice once)
    C->>W: create: --report-dir · --report-file <role>-1.json · card envelope lines · task · warming switch
    Note over C: handle held from launch (section 6)
    C->>C: record the handle and the dir (Implement: record ref=worker)
    C->>T: watch --dir --path <role>-1.json (background), launched with the message
    W->>T: put --exclusive --command <cmd> (validates, then writes the expected file)
    W-->>C: closing line (SubagentHandback when offered)
    Note over C,T: no closing line: the watch with --path ends delivered 60 s after the file was saved
    C->>T: stop the watch · receive --path <role>-1.json --command <cmd>
    T-->>C: accepted: kind terminal or progress, full or summarized payload
    C->>W: continuation (--report-file <role>-2.json), after the turn has ended
    C->>T: new watch for that message
    W-->>C: closing line …
    C->>W: dispose batch: dispose.js · native stop (a running watch ends closed)
    C->>T: close (at run close, removes the dir and its .retired copy)
```

The creation message opens with `--report-dir <dir>` and `--report-file
<role>-1.json`, then the card's envelope lines (backfill's `--transfer-dir`,
Direct Build's `--direct-build` lines), then the task. Every later message
opens with the same two lines, the file name counted up. A worker question
reaches the coordinator only as a `needs_input` report; the worker stays alive
until the answer arrives as a continuation.

> **Links:** [section 6](#6-routing-across-harnesses)

## 2. Report transport

**Prompts:** Always loaded: 14.4k; with every on-demand file: 14.4k.

```mermaid
flowchart TD
    subgraph AUTH["subagent-worker.md (4.2k) › § Save and close"]
        A1["Compose the answer of its contract"]
        A1 --> A2["Write &lt;dir&gt;/&lt;name&gt;.draft with the native file tool"]
        A2 --> A3>"subagent-reports.js put --exclusive --command &lt;cmd&gt;<br/>validates, then writes the named file"]
        A3 -->|"outcome: report-invalid<br/>(nothing written)"| A2
        A3 -->|"state: gone"| A4["Write nothing more, arm no wait,<br/>end with the stop literal"]
        A3 -->|written| A5["Close the turn with one closing line<br/>SubagentHandback when the session offers it"]
        LC>"§ Long commands: run-logged.js --dir --log -- &lt;command&gt;<br/>output log + heartbeat in the dir"]
    end
    A5 --> R1
    subgraph RECV["subagent-coordinator.md (10.2k) › § Receive"]
        R1>"subagent-reports.js receive --path &lt;expected file&gt; --command &lt;cmd&gt;<br/>kind from content · validate"]
        R1 -->|"accepted, kind terminal"| ACT["Act on validation.payload<br/>field for needed omissions · follow next"]
        R1 -->|"accepted, kind progress"| PRG>"sai-state emit --progress --report-dir --report-file<br/>advances the step machine, then the next pointer"]
        R1 -->|"report-invalid (a missing file included)"| INV[["🔗 § Invalid reports and hung workers (section 3)"]]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class A1,A2,A3,A4,A5,LC subagent
```

**Schema:** `status` is `completed`, `failed`, `cancelled`, or `needs_input`
(with `question` and `options`); a `completed` report may carry an `outcome` its
command admits. `worker-report-validator.js` closes each command to its role
fields, and its `validate --help` lists them. `put --command` and `receive` load
the same validator and read the kind from the content: `event` makes a progress
report, `status` the terminal report of that command; a payload with both or
neither is invalid. An accepted payload above 8,000 characters makes `receive`
print only its verdict, kind, `status`, `summary`, `event`, and a needs_input
`question` and `options`, with each other field's size and `field` read call
listed in `validation.summarized`; `field` reads that field, in parts above the
same limit, and `plan-git.js scope --changes-report` takes the changed files from
the file without a retyped list. A progress report names no separate file kind. A message that
carries its result inline is an invalid report. A budget agent saves its
output contract with `put` and no `--command`; its dispatcher reads the file
directly, with no `receive` and no watch.

> **Links:** [section 3](#3-invalid-reports-and-hung-workers)

## 3. Invalid reports and hung workers

**Prompts:** Always loaded: 10.2k; with every on-demand file: 20.2k.

```mermaid
flowchart TD
    subgraph INV["subagent-coordinator.md (10.2k) › § Invalid reports and hung workers"]
        I1["First invalid report<br/>→ same worker, validator errors, no work redone"]
        I1 -->|"second consecutive, or a dead worker"| I2["Replace the worker: new dir, new worker,<br/>hand-over written by the coordinator"]
        I2 --> I3(["Budget of 3 attempts exhausted → the caller's obstacle rule<br/>(escalate; Deep Review audits record failed)"])
    end
    subgraph EXP["policies/expert.md (10.0k) › § Worker pass"]
        E1["Expert: first invalid report back once to the same expert;<br/>then the caller's outcome (Plan/default: one closing-report line ·<br/>Build: failed pass + revert · Deep Review: stop, no final commit ·<br/>Explore: Retry / Decline)"]
    end
    I1 -.->|"expert worker"| E1
    subgraph WCH["subagent-coordinator.md (10.2k) › § Watch"]
        U0>"watch --dir --path &lt;expected file&gt; (background), one per message<br/>any file activity in the dir restarts the 20-minute window"]
        U0 -->|"ended: delivered"| DLV["Receive the expected file as § Receive says"]
        U0 -->|"ended: timeout"| RT{"Route"}
        RT -->|"native"| PG["Ping: Write alive to &lt;dir&gt;/heartbeat …<br/>+ watch --grace --path in the same response"]
        RT -->|"cross route"| GR["No ping (a running turn receives no message):<br/>watch --grace --path alone"]
        PG & GR -->|"ended: delivered"| DLV
        PG & GR -->|"ended: active, or the closing line"| ALIVE["Alive: launch a fresh watch"]
        PG & GR -->|"ended: timeout"| DEAD["Dead: dispose, then replace"]
        U0 -->|"ended: closed"| CL["Dir disposed: nothing follows"]
    end
    DEAD --> I2
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class I1,PG subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class E1 lazysub
    style EXP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

A worker that runs a long command goes through `run-logged.js` (`subagent-worker.md`
§ Long commands), so its directory shows activity (the log and a heartbeat every
10 minutes) while a test suite runs. A helper of a worker lives in a subdirectory
of the worker's directory, so a helper's writes count as the worker's. A
hung worker is therefore detected after 20 + 5 minutes of inactivity in its
directory. The watch of a message is stopped in the batch that handles the
worker's closing line; a watch still running at a dispose point ends by itself
with `ended: closed` once `dispose.js` renames the directory (section 5).

> **Links:** [section 5](#5-dispose)

## 4. Continuations

**Prompts:** Always loaded: 29.2k; with every on-demand file: 29.2k.

```mermaid
flowchart TD
    subgraph CT["subagent-coordinator.md (10.2k) › § Continue"]
        TE{"Worker's turn has ended?<br/>(Claude Code: completed notification;<br/>opencode and cross routes: as the binding says;<br/>or a report received through ended: delivered)"}
        TE -->|yes| H{"Binding § Continue: handle check<br/>result names the captured handle?"}
        TE -->|"no (the ping only)"| PING["Ping: the one message sent into a running turn<br/>(native routes)"]
        H -->|"another session"| ST["Stop that session,<br/>resend once to the captured handle"]
        ST -->|"second time"| OB(["Obstacle of the step"])
        H -->|match| SEND["Send the next message:<br/>--report-dir · --report-file &lt;role&gt;-&lt;n+1&gt;.json · pointer or answer<br/>+ new watch"]
    end
    subgraph CW["cache-warming.md (19.0k) › § The switch"]
        SW["Warming switch at the end of every task message<br/>(none to a cross-routed agent)"]
    end
    SEND --> SW
    SW -.->|"worker wake"| STOP{"Disposed, gone or malformed?"}
    STOP -->|yes| HALT["Stop literal · no re-arm"]
    STOP -->|no| PENDING{"Re-arm only on continue.<br/>Required put unsent and wait not known closed?"}
    PENDING -->|yes| RESUME["Resume this turn · keep any explorer wait<br/>then Save and close"]
    PENDING -->|no| ACK["Wake literal only"]
    WK["subagent-coordinator.md (10.2k) › § Receive<br/>wake or stop literal, or the legacy ok: never a result"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class ST,SEND,PING,STOP,HALT,PENDING,RESUME,ACK subagent
```

The coordinator ends every task message with the **warming switch** when it
wants the worker's prompt cache kept warm. A dispatcher reads only § The switch of
`cache-warming.md`. A wake answer (the wake or stop literal, or the legacy `ok`)
is never a result: `subagent-coordinator.md` § Receive keeps the coordinator
waiting with the watch armed.
A stop call never waits for a turn to end. A `needs_input` report keeps the worker
alive, and its answer reaches it as a continuation.

> **Links:** none beyond this page.

## 5. Dispose

**Prompts:** Always loaded: 10.2k; with every on-demand file: 10.2k.

```mermaid
flowchart TD
    subgraph DP["subagent-coordinator.md (10.2k) › § Dispose"]
        P1["¶ Last use"] & P2["¶ Replacement"] & P3["¶ Abandon or stop"] & P4["¶ Close<br/>before the closing report, every outcome"] --> B
        B["One response per point:<br/>one dispose.js call for every worker of the point<br/>and the native stops; no watch stop"]
    end
    B --> DS>"dispose.js --worker route,handle,dir …<br/>renames each dir to &lt;dir&gt;.retired · runs the route's stop ·<br/>closes the warming chains of the session and of the dir<br/>prints due first: TaskStop per claude worker still owed"]
    B --> SC{"Native stop"}
    SC -->|"Claude Code"| TS["TaskStop(agent ID)<br/>No task found = disposed"]
    SC -->|"opencode-routed from Claude Code"| TB["TaskStop on the Bash task of its turn (while held)"]
    SC -->|"opencode, Claude-routed from opencode"| NN["none: dispose.js removes the shells<br/>or runs claude-dispatch.js stop"]
    DS --> GONE["The original dir is gone:<br/>a later put answers gone, live answers gone,<br/>a running watch ends closed"]
    GONE --> LV["Native opencode worker only:<br/>live before its first write after a shell command"]
    DS --> CLS["Run close: subagent-reports.js close<br/>removes the dir and its .retired copy"]
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class TS,TB,DS subagent
```

**¶ Helpers:** a one-shot helper (`budget-executor`, `budget-subagent`) is
disposed after its result; a live explorer is kept for the whole run and
disposed at its end. A helper directory is not renamed at the helper's dispose:
its owner closes it at its own end (a directory whose files pass to a later
phase, such as Plan's research directory, closes with the run). Plan's Design
worker outlives its segment only for expert-related work; plan RED closes with
the segment. In `/sai-build` the kept build worker lives to the close of the
expert stage, the review worker to the close of the review stage, and the
expert to the end of the final verification; an empty product runs no stage and
disposes the kept build worker at once.

**Resume (Implement).** After a compaction or a `recovered` opening, before it
creates a worker with reason `resume`, the implement segment disposes that
role's recorded handle in one batch: the `dispose.js` call on the handle and the
report directory taken from `run.report_dirs`, and the native stop.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-subagent](../workers/budget-subagent.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [`/sai-plan`](../commands/sai-plan.md) · [`/sai-build`](../commands/sai-build.md) ·
> [implement segment](../coordinators/implement-segment.md)

## 6. Routing across harnesses

**Prompts:** Always loaded: 0.0k; with every on-demand file: 10.3k.

The worker directory's `open --agent` answers the route before every
creation, a replacement included, and the binding's § Create follows it; a
continuation keeps the route its worker was created with. On both cross routes
the message files live in the worker's own report directory (`message-<n>.txt`),
and `start` writes the handle to `<file>.session` beside them.

```mermaid
flowchart LR
    RQ>"subagent-reports.js open --agent<br/>route of every creation (route function<br/>of the other harness's dispatch tool)"]
    RQ -->|"native"| NAT["Agent(run_in_background) / subagent(background)<br/>handle: the agentId / sessionID the call returns"]
    RQ -.->|"opencode, from Claude Code"| OD
    RQ -.->|"claude, from opencode"| CD
    subgraph ODP["opencode-dispatch.md (5.1k) › § Create"]
        OD>"opencode-dispatch.js start (background Bash)<br/>handle: sessionID written to &lt;input-file&gt;.session<br/>as soon as the first streamed event names it"]
    end
    subgraph CDP["claude-dispatch.md (5.2k) › § Create"]
        CD>"claude-dispatch.js start (background shell)<br/>handle: the UUID it writes to &lt;input-file&gt;.session<br/>before it launches the turn"]
    end
    style ODP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style CDP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

| Coordinator harness | Agent file says | Create (first task in the message) | Continue | Stop (with the `dispose.js` call of the point) | Ping | Warming |
|---|---|---|---|---|---|---|
| Claude Code | no `harness:` or `harness: claude` | `Agent(run_in_background)`; handle: the `agentId` | `SendMessage`, after the `completed` notification | `TaskStop` (route `claude`) | yes | switch sent |
| Claude Code | `harness: opencode` | `opencode-dispatch.js start` in a background `Bash`; handle: the `sessionID` it writes early to `<input-file>.session` | `opencode-dispatch.js continue` after the turn ends | route `opencode-routed` (`TaskStop` on the turn's `Bash` task while held) | none | none |
| opencode | — | `subagent(background)`; handle: the `sessionID` | `subagent` with `sessionID`, after the turn has ended (a `running` notification whose only work is its own `wait.js warm` marks an ended turn too) | route `opencode` (`--cwd`) | yes | switch sent |
| opencode | Claude-routed worker | `claude-dispatch.js start` in a background shell; handle: the UUID it writes to `<input-file>.session` before the turn | `claude-dispatch.js continue` | route `claude-routed` | none | none |

No route has a ready turn. A first turn that never reached the other CLI
(`failed` with `exit_code: null`) falls back to the native call with the same
message and one notice; any other failed first turn is an ordinary failed turn
of the step. A message to a cross-routed worker carries no extra line beyond
`--report-dir` and `--report-file`. A cross route sends no ping, because a
running turn receives no message; its 5-minute grace watch still runs.

> **Links:** none beyond this page.

## Where it is used

Every routed worker page follows this protocol:
[sai-1-spec-proposal-worker](../workers/sai-1-spec-proposal-worker.md),
[sai-2-design-worker](../workers/sai-2-design-worker.md),
[sai-2-red-worker](../workers/sai-2-red-worker.md),
[sai-3-red-worker](../workers/sai-3-red-worker.md),
[sai-3-green-worker](../workers/sai-3-green-worker.md),
[sai-4-review-worker](../workers/sai-4-review-worker.md),
[sai-5-security-worker](../workers/sai-5-security-worker.md),
[sai-6-performance-worker](../workers/sai-6-performance-worker.md),
[sai-7-accessibility-worker](../workers/sai-7-accessibility-worker.md),
[sai-direct-build-worker](../workers/sai-direct-build-worker.md),
[sai-backfill-worker](../workers/sai-backfill-worker.md),
[sai-archive-worker](../workers/sai-archive-worker.md),
[sai-merge-worker](../workers/sai-merge-worker.md),
[sai-commit-worker](../workers/sai-commit-worker.md), and
[sai-expert-worker](../workers/sai-expert-worker.md). The budget agents use
section 2's transport without the schema (`subagent-worker.md` § Budget agents).

## Links

| Node | Page |
|---|---|
| Routed workers | see § Where it is used |
| Budget agents | [budget-explorer](../workers/budget-explorer.md) · [budget-executor](../workers/budget-executor.md) · [budget-subagent](../workers/budget-subagent.md) |
| Coordinators with documented dispose exceptions | [`/sai-plan`](../commands/sai-plan.md) · [`/sai-build`](../commands/sai-build.md) · [implement segment](../coordinators/implement-segment.md) |

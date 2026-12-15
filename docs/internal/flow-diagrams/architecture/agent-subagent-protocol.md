# Agent ↔ subagent protocol

| | |
|---|---|
| Kind | Architecture: a cross-cutting contract, no Load tree |
| Binding | `sai/orchestration/workers/bindings/{claude,opencode}/standalone-worker-template.md` (§ Create, § Coordinator cycle, § Continue, § Warm and dispose), materialized per worker (`{phase}-worker.md`); the agent file of each routed worker is materialized from `agents/{claude,opencode}/worker-template.md` (`sai/install-manifest.json` `worker-matrix.templates`) |
| Lifecycle | `sai/policies/worker-lifecycle.md`: § Dispose, § Same-turn batch, § Continuation timing, § Stop call, § Outcomes, § Worker side |
| Reports | `sai/policies/worker-report-transport.md` (schema, role fields) · `worker-report-author.md` (worker side) · `worker-report-receiver.md` (coordinator side, invalid and undelivered reports, watch lifetime) · `worker-report-budget.md` (budget agents) |
| Cross-harness routing | `sai/policies/opencode-dispatch.md` (Claude Code coordinator → opencode agent) · `sai/policies/claude-dispatch.md` (opencode coordinator → Claude Code worker) |
| Warming | `sai/policies/cache-warming.md` (the switch, the `warming:` diagnostic, wake literals) |
| Tools | `sai/tools/subagent-reports.js` (subcommands: see its `--help`), `worker-report-validator.js`, `opencode-dispatch.js`, `claude-dispatch.js`, `dispose-shells.js` |

## Role

How a coordinator (the main session, or a coordinator subagent such as
one of its segment workers) talks to the subagents it creates. Every routed worker
and every budget agent starts with its task in the creation message, with no
handshake. A routed worker then follows the same protocol: inline task
messages, reports as **files plus hash** that `put` validates before saving, a
**receive** check before any field is read, one **watch** per report directory
for as long as a worker of it lives, and an unconditional **dispose**. Budget
agents use the same transport with no schema. Only the dispatcher calls differ
per harness. The binding's § Coordinator cycle states the generic coordinator
side once; each card adds only its own data (report `--command`, extra envelope
lines, writable paths, report names, run-state records, hand-overs, dispose
points, exceptions).

| Term | Meaning |
|---|---|
| Handle | The identifier of a created worker, held from launch on every route and taken from the creation call or its dispatch tool, never from worker text (section 6). Lives in conversation state, and in the run state where the caller records it (Implement). |
| Report directory | A private directory under the SAI temp root, opened once per run with `subagent-reports.js open`; every worker receives it as the first line, `--report-dir`, of its creation message. |
| Report reference | `{path, sha256}` of a saved report: the only thing a worker returns. |
| Ledger | `.sai-accepted` in the report directory: the references already received. |
| Outstanding message | A message sent to a worker and not yet answered by an accepted or a `needs_input` report. |
| Handback | A subagent's reply (a reference, a helper's text). |
| Protocol literal | The wake and stop literals of `cache-warming.md`: never a result. |

## 1. Lifecycle

**Prompts:** Always loaded: 40.9k; with every on-demand file: 40.9k.

The coordinator loads `worker-report-receiver.md` and `worker-lifecycle.md`
(through the binding); the worker loads `worker-report-author.md`.

```mermaid
sequenceDiagram
    participant C as Coordinator<br/>policies/worker-report-receiver.md (20.2k)<br/>policies/worker-lifecycle.md (17.5k)
    participant T as subagent-reports.js
    box rgba(37,99,235,0.12) Subagents
        participant W as Routed worker<br/>policies/worker-report-author.md (3.2k)
    end
    C->>T: open (once per run) → report dir
    C->>C: guard snapshot (when the card runs a guard window)
    C->>C: route query (opencode-dispatch.js route)
    C->>W: create: --report-dir · --harness (cross-routed) · card envelope lines · task · warming switch
    Note over C: handle held from launch (section 6)
    C->>C: record the handle (Implement: record ref=worker)
    C->>T: watch (background), launched with the creation message
    W->>T: put --exclusive --command <cmd> (validates, then writes)
    T-->>W: {path, sha256} · report-invalid → fix the draft, put again · retired/gone → stop literal
    W-->>C: {path, sha256} + warming: true|false
    C->>T: receive --kind terminal --command <cmd>
    T-->>C: accepted + payload (recorded in the ledger)
    Note over C,T: the watch keeps running across results and continuations
    C->>W: continuation (next step, fix round, answer)
    W-->>C: {path, sha256} …
    C->>W: dispose batch: stop call (TaskStop / dispose-shells.js / dispatch tool)
    C->>T: same batch: retire-handle · stop the watch (last live worker of the directory)
    C->>T: close (after the last worker of the directory)
```

The creation message opens with `--report-dir <path>`, followed by `--harness`
on a cross-routed worker and any envelope line the card adds (backfill's
`--transfer-dir`, Direct Build's `--direct-build` lines), then the task. Later
messages leave it out, and a later `--report-dir` line replaces the kept one (as
the `/sai-build` stages do for the kept build worker). A worker question reaches
the coordinator only as a `needs_input` report; the worker stays alive until the
answer arrives as a continuation.

> **Links:** [section 6](#6-routing-across-harnesses)

## 2. Report transport

**Prompts:** Always loaded: 35.5k; with every on-demand file: 35.5k.

```mermaid
flowchart TD
    subgraph SCH["worker-report-transport.md (12.0k) › § Report schema"]
        S1["Closed schema + § Role fields of each command<br/>(the validator's table)"]
    end
    subgraph AUTH["worker-report-author.md (3.2k)"]
        A1["Compose the report of its contract"]
        A1 --> A2["Write a draft file in the report dir<br/>(*.draft.*)"]
        A2 --> A3>"subagent-reports.js put --exclusive --command &lt;cmd&gt;<br/>liveness, then validation, then write"]
        A3 -->|"outcome: report-invalid<br/>(nothing written)"| A2
        A3 -->|"state: retired / gone"| A4["Write nothing more, arm no wait,<br/>end with the stop literal"]
        A3 -->|written| A5["Return only {path, sha256}<br/>+ warming: line beside it"]
    end
    S1 -.- A1
    A5 --> R1
    subgraph RECV["worker-report-receiver.md (20.2k) › § Receiver boundary"]
        R1>"subagent-reports.js receive<br/>duplicate check · hash · validate · record in the ledger"]
        R1 -->|"already: true"| DUP["Repeat: no attempt, no continuation"]
        R1 -->|accepted| ACT["Act on validation.payload<br/>(never read the file again)"]
        R1 -->|"recorded (progress-…)"| PRG>"sai-state emit --progress<br/>advances the step machine"]
        R1 -->|"report-invalid / delivery-failed"| INV[["🔗 § Invalid reports (section 3)"]]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class A1,A2,A3,A4,A5 subagent
```

**§ Report schema:** `status` is `completed`, `failed`, `cancelled`, or
`needs_input` (with `question` and `options`); a `completed` report may carry an
`outcome` its command admits. `worker-report-validator.js` closes each command to
its role fields: the table of `worker-report-transport.md` § Role fields, for the
commands of the `<command>` list of `worker-report-receiver.md` § Receiver
boundary. `put --command` and `receive` load the same validator; the coordinator
still receives every report, because a worker can skip the flag. A `progress-`
report needs no `--command`. A message that carries its result inline is an
invalid report.

> **Links:** [section 3](#3-invalid-and-undelivered-reports)

## 3. Invalid and undelivered reports

**Prompts:** Always loaded: 20.2k; with every on-demand file: 30.9k.

```mermaid
flowchart TD
    subgraph INV["worker-report-receiver.md (20.2k) › § Invalid reports"]
        I1["First invalid report<br/>→ same worker, validator errors, no work redone"]
        I1 -->|"second consecutive"| I2["Replace the worker<br/>hand-over written by the coordinator"]
        I2 --> I3(["Budget exhausted → the caller's obstacle rule<br/>(escalate; Deep Review audits record failed)"])
    end
    subgraph EXP["policies/expert.md (10.7k) › § Worker pass"]
        E1["Expert: first invalid report back once to the same expert;<br/>then the caller's outcome (Plan/default: one closing-report line ·<br/>Build: failed pass + revert · Deep Review: stop, no final commit ·<br/>Explore: Retry / Decline)"]
    end
    I1 -.->|"expert worker"| E1
    subgraph UND["worker-report-receiver.md (20.2k) › § Undelivered reports"]
        U0>"¶ Watch: subagent-reports.js watch (background)<br/>launched with the creation message, one per report dir<br/>report dir + writable paths, silent after 20 min"]
        U0 -->|"reports not in the ledger"| U1["¶ Found: receive each, in creation order<br/>relaunch while a worker of the dir is alive"]
        U0 -->|"empty list / ended: silent"| OUT{"¶ Watch lifetime<br/>message outstanding?"}
        OUT -->|"no"| NO["No obstacle, relaunch nothing<br/>the next message relaunches it"]
        OUT -->|"yes, empty"| U2["¶ Empty: relaunch, say nothing"]
        OUT -->|"yes, silent"| U3["¶ Silent: ask once for the report;<br/>second silent → replace"]
        WP["¶ Writable paths: a message that names other paths<br/>→ stop and relaunch with the new file"]
        RW["¶ Reply without a reference<br/>(reworded literal, inline result)"] --> SC>"Immediate scan of the report dir"]
        SC -->|found| U1
        SC -->|none| I1
    end
    U3 -->|"second silent"| I2
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class I1,U3 subagent
    classDef lazysub stroke:#2563eb,stroke-width:2px,stroke-dasharray: 2 3
    class E1 lazysub
    style EXP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

A worker whose brief names a **scratch folder** streams long commands into a log
there (`worker-lifecycle.md` § Worker side › ¶ Long commands), so the watch counts
a running test suite as activity instead of silence. The watch is stopped only
in the dispose batch of the last live worker of its directory (section 5),
always before the directory closes.

> **Links:** [section 5](#5-dispose)

## 4. Continuations

**Prompts:** Always loaded: 42.1k; with every on-demand file: 42.1k.

```mermaid
flowchart TD
    subgraph CT["worker-lifecycle.md (17.5k) › § Continuation timing"]
        H{"¶ Handle check<br/>returned id = captured handle?"}
        H -->|"stray session"| ST["Stop + retire it in one batch,<br/>resend once to the captured handle"]
        H -->|match| HAR{"Harness"}
        HAR -->|"Claude Code"| OPT["Optimistic send: SendMessage<br/>as soon as the handback arrives"]
        HAR -->|"opencode, or a routed agent"| WAIT["Send after the turn has ended<br/>(opencode: or a running one with only its own wait.js warm)"]
        OPT --> REJ{"¶ Rejection<br/>reply repeats an accepted report reference?"}
        REJ -->|yes| RS["Wait for the completed notification,<br/>resend the same message once"]
        RS -->|"rejected again"| OB(["¶ Second rejection → obstacle of the step"])
    end
    subgraph CW["cache-warming.md (24.6k) › § The switch"]
        SW["Warming switch at the end of every task message<br/>(none to a cross-routed agent: warming: false)"]
        WA["¶ Wake acknowledgement<br/>wake or stop literal: never a result"]
    end
    OPT & WAIT --> SW
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class ST,OPT,WAIT,RS subagent
```

The coordinator ends every task message with the **warming switch** when it
wants the worker's prompt cache kept warm; warming itself is unchanged. A wake
answer (the wake or stop literal) is never a result: the coordinator keeps
waiting with the watch armed. Optimistic send and its rejection path stay for
continuations after a report, which a wake can repeat.

> **Links:** none beyond this page.

## 5. Dispose

**Prompts:** Always loaded: 17.5k; with every on-demand file: 17.5k.

```mermaid
flowchart TD
    subgraph DP["worker-lifecycle.md (17.5k) › § Dispose"]
        P1["¶ Last use"] & P2["¶ Replacement"] & P3["¶ Abandon or stop"] & P4["¶ Close<br/>before the close event, every outcome"] --> B
        B["§ Same-turn batch<br/>every stop + retire-handle of the point,<br/>and the stop of every watch that ends with it, in one response"]
    end
    B --> SC
    subgraph SCALL["worker-lifecycle.md (17.5k) › § Stop call"]
        SC{"Harness of the worker"}
        SC -->|"Claude Code"| TS["TaskStop(agent ID)<br/>No task found = disposed"]
        SC -->|"opencode"| DS>"dispose-shells.js --session …<br/>removed / none / failed → dispose message rule"]
        SC -->|"opencode-routed from Claude Code"| TB["TaskStop on the Bash task of its turn"]
        SC -->|"Claude-routed from opencode"| CD>"claude-dispatch.js stop --session"]
        TS & DS & TB & CD --> RH>"¶ Retire the handle<br/>subagent-reports.js retire-handle: a later put is refused"]
    end
    subgraph OC["worker-lifecycle.md (17.5k) › § Outcomes"]
        O1["¶ Already ended: counts as disposed"]
        O2["¶ Lost handle: a handle the run state still holds<br/>is disposed on resume (Implement); one held nowhere is skipped"]
    end
    RH --> OC
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class TS,DS,TB,CD subagent
```

**¶ Helpers:** a one-shot helper (`budget-executor`, `budget-subagent`) is
disposed after its result; a live explorer is kept for the whole run and
disposed at its end. Plan's Design worker outlives its segment only for
expert-related work; plan RED closes with the segment. In `/sai-build` the kept
build worker lives to the close of the expert stage, the review worker to the
close of the review stage, and the expert to the end of the final verification;
an empty product runs no stage and disposes the kept build worker at once.

**Resume (Implement).** After a compaction or a `recovered` opening, before it
creates a worker with reason `resume`, the implement segment disposes that
role's recorded handle in one batch: the stop call, and `retire-handle` on the
report directory taken from `run.report_dirs`.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-subagent](../workers/budget-subagent.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [`/sai-plan`](../commands/sai-plan.md) · [`/sai-build`](../commands/sai-build.md) ·
> [implement segment](../coordinators/implement-segment.md)

## 6. Routing across harnesses

**Prompts:** Always loaded: 0.0k; with every on-demand file: 15.1k.

The binding's § Create runs the route query before every creation, a
replacement included; a continuation keeps the route its worker was created
with.

```mermaid
flowchart LR
    RQ>"§ Route: opencode-dispatch.js route<br/>(binding § Create, every creation)"]
    RQ -->|"native"| NAT["Agent(run_in_background) / subagent(background)<br/>handle: the agentId / sessionID the call returns"]
    RQ -.->|"opencode, from Claude Code"| OD
    RQ -.->|"claude, from opencode"| CD
    subgraph ODP["opencode-dispatch.md (7.3k) › § Create"]
        OD>"opencode-dispatch.js start (background Bash)<br/>handle: sessionID written to &lt;input-file&gt;.session<br/>as soon as the first streamed event names it"]
    end
    subgraph CDP["claude-dispatch.md (7.8k) › § Create"]
        CD>"claude-dispatch.js session → UUID, then start<br/>handle: the UUID chosen before start"]
    end
    style ODP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
    style CDP stroke-dasharray: 5 5,stroke:#d97706,stroke-width:2px
```

| Coordinator harness | Agent file says | Create (first task in the message) | Continue | Stop | Warming |
|---|---|---|---|---|---|
| Claude Code | no `harness:` or `harness: claude` | `Agent(run_in_background)`; handle: the `agentId` | `SendMessage` (optimistic) | `TaskStop` | switch sent |
| Claude Code | `harness: opencode` | `opencode-dispatch.js start` in a background `Bash`; handle: the `sessionID` it writes early to `<input-file>.session` | `opencode-dispatch.js continue` after the turn ends | `TaskStop` on the turn's `Bash` task | none, `warming: false` |
| opencode | — | `subagent(background)`; handle: the `sessionID` | `subagent` with `sessionID`, after the completion notification, or a `running` one listing only its own `wait.js warm` | `dispose-shells.js` (+ `dispose` message rule) | switch sent |
| opencode | Claude-routed worker | `claude-dispatch.js start`; handle: the UUID chosen before it | `claude-dispatch.js continue` | `claude-dispatch.js stop` | none, `warming: false` |

No route has a ready turn. A first turn that never reached the other CLI
(`failed` with `exit_code: null`) falls back to the native call with the same
message and one notice; any other failed first turn is an ordinary failed turn
of the step. A task message to a cross-routed worker adds `--harness
<coordinator harness>` right after `--report-dir`, so its tools find the
coordinator's SAI temp root.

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
section 2's transport without the schema (`worker-report-budget.md`).

## Links

| Node | Page |
|---|---|
| Routed workers | see § Where it is used |
| Budget agents | [budget-explorer](../workers/budget-explorer.md) · [budget-executor](../workers/budget-executor.md) · [budget-subagent](../workers/budget-subagent.md) |
| Coordinators with documented dispose exceptions | [`/sai-plan`](../commands/sai-plan.md) · [`/sai-build`](../commands/sai-build.md) · [implement segment](../coordinators/implement-segment.md) |

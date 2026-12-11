# Agent ↔ subagent protocol

| | |
|---|---|
| Kind | Architecture: a cross-cutting contract, no Load tree |
| Binding | `sai/orchestration/workers/bindings/{claude,opencode}/standalone-worker-template.md`, materialized per worker (`{phase}-worker.md`) |
| Lifecycle | `sai/policies/worker-lifecycle.md`: § Dispose, § Same-turn batch, § Continuation timing, § Stop call, § Worker side |
| Reports | `sai/policies/worker-report-transport.md` (schema, role fields) · `worker-report-author.md` (worker side) · `worker-report-receiver.md` (coordinator side, invalid and undelivered reports) · `worker-report-budget.md` (budget agents) |
| Cross-harness routing | `sai/policies/opencode-dispatch.md` (Claude Code coordinator → opencode agent) · `sai/policies/claude-dispatch.md` (opencode coordinator → Claude Code worker) |
| Warming | `sai/policies/cache-warming.md` (the switch, the `warming:` diagnostic, wake literals) |
| Tools | `sai/tools/transfer.js` (`open`, `put`, `receive`, `watch`, `status`, `live`, `retire-handle`, `close`), `opencode-dispatch.js`, `claude-dispatch.js`, `dispose-shells.js` |

## Role

How a coordinator (the main session, or a coordinator subagent such as
`sai-plan-coordinator`) talks to the subagents it creates. Every routed worker
follows the same five-part protocol: a **ready** handshake, inline task messages,
reports as **files plus hash**, a **receive** check before any field is read, and
an unconditional **dispose**. Budget agents use the same transport with no
schema. Only the dispatcher calls differ per harness.

| Term | Meaning |
|---|---|
| Handle | The identifier captured at creation: the agent ID on Claude Code, the `sessionID` on opencode. Lives in conversation state only. |
| Report directory | A private directory under the SAI temp root, opened once per run with `transfer.js open`; every worker receives it as `--report-dir`. |
| Report reference | `{path, sha256}` of a saved report: the only thing a worker returns. |
| Ledger | `.sai-accepted` in the report directory: the references already received. |
| Handback | A subagent's reply (`event: ready`, a reference, a helper's text). |
| Protocol literal | `event: ready`, the wake and stop literals of `cache-warming.md`: never a result. |

## 1. Lifecycle

**Prompts:** Always loaded: 38.5k; with every on-demand file: 38.5k.

```mermaid
sequenceDiagram
    participant C as Coordinator<br/>policies/worker-report-receiver.md (18.9k)<br/>policies/worker-lifecycle.md (17.1k)
    participant T as transfer.js
    box rgba(37,99,235,0.12) Subagents
        participant W as Routed worker<br/>policies/worker-report-author.md (2.6k)
    end
    C->>T: open (once per run) → report dir
    C->>C: route query (opencode-dispatch.js route)
    C->>W: create: ready prompt only
    W-->>C: event: ready, changed_files: []
    C->>C: record handle (role, reason create)
    C->>W: --report-dir, Active step: … — follow <path>, brief, warming switch
    C->>T: watch (background) over report dir + writable paths
    W->>T: live, then put --exclusive (report file)
    W-->>C: {path, sha256} + warming: true|false
    C->>T: receive --kind terminal --command <cmd>
    T-->>C: accepted + payload (recorded in the ledger)
    C->>T: stop the watch
    C->>W: continuation (next step, fix round, answer)
    W-->>C: {path, sha256} …
    C->>W: stop call (TaskStop / dispose-shells.js)
    C->>T: retire-handle (same batch)
    C->>T: close (after the last worker of the directory)
```

The first task message opens with `--report-dir <path>`; later messages leave it
out, and a new `--report-dir` line replaces the kept one (as the `/sai-build`
stages do for the build worker). A worker question reaches the coordinator only
as a `needs_input` report; the worker stays alive until the answer arrives as a
continuation.

> **Links:** none beyond this page.

## 2. Report transport

**Prompts:** Always loaded: 21.5k; with every on-demand file: 21.5k.

```mermaid
flowchart TD
    subgraph AUTH["worker-report-author.md (2.6k)"]
        A1["Compose the report<br/>closed schema + role fields of its command"]
        A1 --> A2["Write a draft file in the report dir<br/>(*.draft.*)"]
        A2 --> A3>"¶ Liveness guard: transfer.js live<br/>retired / gone → stop literal, write nothing"]
        A3 --> A4>"transfer.js put --exclusive<br/>new name per response, never overwrite"]
        A4 --> A5["Return only {path, sha256}<br/>+ warming: line beside it"]
    end
    A5 --> R1
    subgraph RECV["worker-report-receiver.md (18.9k) › § Receiver boundary"]
        R1>"transfer.js receive<br/>duplicate check · hash · validate · record in the ledger"]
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
its role fields (`implement`, `spec`, `design`, `review`, `build-review`,
`adversarial-expert-review`, …). A message that carries its result inline is an
invalid report.

> **Links:** [section 3](#3-invalid-and-undelivered-reports)

## 3. Invalid and undelivered reports

**Prompts:** Always loaded: 18.9k; with every on-demand file: 18.9k.

```mermaid
flowchart TD
    subgraph INV["worker-report-receiver.md (18.9k) › § Invalid reports"]
        I1["First invalid report<br/>→ same worker, validator errors, no work redone"]
        I1 -->|"second consecutive"| I2["Replace the worker<br/>hand-over written by the coordinator"]
        I2 --> I3(["Budget of 3 attempts exhausted → escalate"])
    end
    subgraph UND["worker-report-receiver.md (18.9k) › § Undelivered reports"]
        U0>"¶ Watch: transfer.js watch (background)<br/>report dir + writable paths, silent after 20 min"]
        U0 -->|"reports not in the ledger"| U1["¶ Found: receive each, in creation order"]
        U0 -->|"empty list"| U2["¶ Empty: relaunch, say nothing"]
        U0 -->|"ended: silent"| U3["¶ Silent: ask once for the report;<br/>second silent → replace"]
        RW["¶ Reply without a reference<br/>(reworded literal, inline result)"] --> SC>"Immediate scan of the report dir"]
        SC -->|found| U1
        SC -->|none| I1
    end
    U3 -->|"second silent"| I2
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class I1,U3 subagent
```

A worker whose brief names a **scratch folder** streams long commands into a log
there (`worker-lifecycle.md` § Worker side › ¶ Long commands), so the watch counts
a running test suite as activity instead of silence.

> **Links:** none beyond this page.

## 4. Continuations

**Prompts:** Always loaded: 17.1k; with every on-demand file: 17.1k.

```mermaid
flowchart TD
    subgraph CT["worker-lifecycle.md (17.1k) › § Continuation timing"]
        H{"¶ Handle check<br/>returned id = captured handle?"}
        H -->|"stray session"| ST["Stop + retire it in one batch,<br/>resend once to the captured handle"]
        H -->|match| HAR{"Harness"}
        HAR -->|"Claude Code"| OPT["Optimistic send: SendMessage<br/>as soon as the handback arrives"]
        HAR -->|"opencode, or a routed agent"| WAIT["Send only after the turn has ended"]
        OPT --> REJ{"¶ Rejection<br/>reply repeats the previous handback?"}
        REJ -->|yes| RS["Wait for the completed notification,<br/>resend the same message once"]
        RS -->|"rejected again"| OB(["¶ Second rejection → obstacle of the step"])
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class ST,OPT,WAIT,RS subagent
```

Every continuation ends with the **warming switch** when the coordinator wants
the worker's prompt cache kept warm. A wake answer (the wake or stop literal) is
never a result: the coordinator keeps waiting with the watch armed.

> **Links:** none beyond this page.

## 5. Dispose

**Prompts:** Always loaded: 17.1k; with every on-demand file: 17.1k.

```mermaid
flowchart TD
    subgraph DP["worker-lifecycle.md (17.1k) › § Dispose"]
        P1["¶ Last use"] & P2["¶ Replacement"] & P3["¶ Abandon or stop"] & P4["¶ Close<br/>before the close event, every outcome"] --> B
        B["§ Same-turn batch<br/>every stop + retire-handle of the point in one response"]
    end
    B --> SC
    subgraph SCALL["worker-lifecycle.md (17.1k) › § Stop call"]
        SC{"Harness of the worker"}
        SC -->|"Claude Code"| TS["TaskStop(agent ID)<br/>No task found = disposed"]
        SC -->|"opencode"| DS>"dispose-shells.js --session …<br/>removed / none / failed → dispose message rule"]
        SC -->|"opencode-routed from Claude Code"| TB["TaskStop on the Bash task of its turn"]
        SC -->|"Claude-routed from opencode"| CD>"claude-dispatch.js stop --session"]
        TS & DS & TB & CD --> RH>"¶ Retire the handle<br/>transfer.js retire-handle: a later put is refused"]
    end
    classDef subagent stroke:#2563eb,stroke-width:2px,stroke-dasharray: 5 5
    class TS,DS,TB,CD subagent
```

**¶ Helpers:** a one-shot helper (`budget-executor`, `budget-subagent`) is
disposed after its result; a live explorer is kept for the whole run and
disposed at its end. The design segment of `/sai-plan` and the `/sai-build`
build worker are the documented exceptions that outlive their segment.

> **Links:** [budget-executor](../workers/budget-executor.md) ·
> [budget-subagent](../workers/budget-subagent.md) ·
> [budget-explorer](../workers/budget-explorer.md) ·
> [`/sai-plan`](../commands/sai-plan.md) · [`/sai-build`](../commands/sai-build.md)

## 6. Routing across harnesses

The binding's § Create runs the route query before every creation, a
replacement included; a continuation keeps the route its worker was created
with.

| Coordinator harness | Agent file says | Create | Continue | Stop | Warming |
|---|---|---|---|---|---|
| Claude Code | no `harness:` or `harness: claude` | `Agent(run_in_background)` | `SendMessage` (optimistic) | `TaskStop` | switch sent |
| Claude Code | `harness: opencode` | `opencode-dispatch.js start` in a background `Bash` | `opencode-dispatch.js continue` after the turn ends | `TaskStop` on the turn's `Bash` task | none, `warming: false` |
| opencode | — | `subagent` | `subagent` with `sessionID`, after the turn ends | `dispose-shells.js` (+ `dispose` message rule) | switch sent |
| opencode | Claude-routed worker | `claude-dispatch.js` | `claude-dispatch.js continue` | `claude-dispatch.js stop` | per `claude-dispatch.md` |

A task message to a cross-routed worker adds `--harness <coordinator harness>`
right after `--report-dir`, so its tools find the coordinator's SAI temp root.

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
[sai-commit-worker](../workers/sai-commit-worker.md),
[sai-adversarial-expert-review-worker](../workers/sai-adversarial-expert-review-worker.md),
and the [`/sai-plan` coordinator](../coordinators/sai-plan.md) as the subagent of
[`/sai-explore`](../commands/sai-explore.md). The budget agents use § 2's
transport without the schema (`worker-report-budget.md`).

## Links

| Node | Page |
|---|---|
| Routed workers | see § Where it is used |
| Budget agents | [budget-explorer](../workers/budget-explorer.md) · [budget-executor](../workers/budget-executor.md) · [budget-subagent](../workers/budget-subagent.md) |
| Coordinators with documented dispose exceptions | [`/sai-plan`](../commands/sai-plan.md) · [`/sai-build`](../commands/sai-build.md) |

# worker-dispose Specification

## Purpose
Define how a dispatcher ends the workers and helpers it creates: the dispose points, the one `dispose.js` call per point, the native stops that stay with the coordinator, the liveness guard of a native opencode worker, and the descendant cascade.

## Requirements

### Requirement: Dispose is a dispatcher action

Dispose SHALL be the unconditional action of a dispatcher that ends a worker or helper it created, on the handle it captured from the creation call, never taken from worker text, whatever the warming setting. `sai/policies/subagent-coordinator.md` § Dispose SHALL be the single source of the dispose points and the calls; `sai/policies/cache-warming.md` SHALL point to it. At each point the coordinator SHALL issue, in one response, one `node sai/tools/dispose.js --worker <route>,<session>,<dir> [--worker ...] [--cwd <project-root>]` naming every worker of the point (route `claude`, `opencode`, `claude-routed`, or `opencode-routed`), the native stops (Claude Code `TaskStop` on each worker's agent ID, or on the `Bash` task of an opencode-routed turn while the coordinator holds its id), and the stop of every watch of the point. There is no `dispose` message to the worker, no `retire-handle` record, and no dependence on the worker's warming state. `TaskStop` answering `No task found` SHALL count as disposed. A dispose that finds the agent already finished SHALL NOT be an obstacle, SHALL spend no attempt, and SHALL NOT be retried. A call that comes back cancelled SHALL be re-issued alone in the next response and spend no attempt. A dispose failure SHALL print one notice naming the role and the error, and the run SHALL keep its outcome. A handle that neither the conversation nor the run state holds SHALL be skipped.

#### Scenario: Claude Code dispose
- **WHEN** a Claude Code coordinator disposes a native worker
- **THEN** it issues `dispose.js --worker claude,<agent ID>,<dir>` and `TaskStop` on that agent ID in one response, and sends no `dispose` message

#### Scenario: opencode dispose
- **WHEN** an opencode coordinator disposes a native worker
- **THEN** it issues `dispose.js --worker opencode,<sessionID>,<dir> --cwd <project-root>` and no native stop call

#### Scenario: Cross-routed dispose
- **WHEN** a coordinator disposes a Claude-routed worker (opencode coordinator) or an opencode-routed worker (Claude Code coordinator)
- **THEN** the same call names route `claude-routed` or `opencode-routed` and stops the running turn from its session alone; while the coordinator holds the `Bash` task id of an opencode-routed turn it also issues `TaskStop` on it

#### Scenario: Disposing a finished agent
- **WHEN** a dispatcher reaches a dispose point for an agent that already finished or no longer exists
- **THEN** the stop counts as disposed, spends no attempt, and is not retried

#### Scenario: Dispose failure keeps the run outcome
- **WHEN** a dispose fails for a reason other than the worker having already ended
- **THEN** the coordinator prints one notice naming the worker role and the error and the run continues to its close with its outcome unchanged

#### Scenario: Recorded handle is disposed on resume
- **WHEN** an implement run resumes after a context compaction and its run state still records a role's last handle and directory
- **THEN** the coordinator disposes them with `dispose.js` before it creates the `resume` worker of that role

#### Scenario: Lost handle is skipped
- **WHEN** a compaction lost the handle of a worker and no run state records it
- **THEN** the coordinator disposes the workers whose handles it holds and the run outcome does not change

### Requirement: Coordinators dispose workers at close points

Coordinators SHALL dispose every worker they create, under `sai/policies/subagent-coordinator.md` § Dispose, at its last use (the point after which the coordinator sends no further message to it), when a new worker replaces it (before the replacement receives its first message; a later message from the old worker SHALL NOT be processed as a result), when the user stops the run, abandons the route, or dismisses a question the worker was waiting on (before any run or slice state is reset), and at run close before the `close` event or the closing report, in every outcome. A segment that ends inside a chain of segments SHALL be a close of its own, so its workers are disposed before the next segment starts, unless their last use comes later. A worker paused on a pending `needs_input` question SHALL NOT be disposed until the answer reaches it as a continuation. Each coordinator card (implement, review, audit, spec, design, build, deep-review, merge, commit, archive, backfill, plan and its cycle, the explore Direct Build coordinator, the explore POC lane, the explore slice handling, and the explore body) SHALL state its own dispose points citing `subagent-coordinator.md`. An executor SHALL be disposed after its result.

#### Scenario: Segment boundary in a composite run
- **WHEN** a `/sai-build` segment ends, in any outcome, and the next segment is about to start
- **THEN** the finished segment's workers are disposed before the next segment starts, unless a later segment still uses them

#### Scenario: Pending question keeps the worker
- **WHEN** a worker returns `needs_input` and the coordinator escalates the question to the user
- **THEN** the coordinator does not dispose the worker until the answer is forwarded, and disposes it when the user dismisses the question or stops the run

#### Scenario: Implement close
- **WHEN** `/sai-3-implement` reaches its close, in any outcome
- **THEN** the coordinator disposes the RED and GREEN workers and the live explorer before emitting the `close` event

#### Scenario: Direct Build worker hand-offs
- **WHEN** the explore Direct Build route finishes Step 6, Step 6d, and its final commit
- **THEN** the coordinator disposes the backfill worker when Step 6 completes, the implementer and the expert agent when Step 6d ends, and the archive worker once the final commit exists

#### Scenario: Direct Build close after a reported stop
- **WHEN** the explore Direct Build route closes because a stop was reported and the slice is parked
- **THEN** the coordinator disposes every worker and helper still alive before the Close report

#### Scenario: Audit worker result is its last use
- **WHEN** an audit worker returns its `completed` or `failed` result
- **THEN** the audit coordinator disposes the worker before it verifies the report or commits

#### Scenario: Abandon of a running explore route
- **WHEN** the user abandons or stops a running explore route
- **THEN** the coordinator disposes every worker still alive for it before the slice is parked

#### Scenario: New invocation discards a parked Direct Build slice
- **WHEN** a new `/sai-explore` invocation finds live workers of a parked Direct Build slice in the chat
- **THEN** it disposes them before the slice state is reset

#### Scenario: POC implementer last use
- **WHEN** the explore POC lane reaches the end of its Step 2, or exits earlier
- **THEN** the coordinator disposes the POC implementer before the destroy question can remove the worktree it works in

#### Scenario: Replacement disposes the old worker first
- **WHEN** a coordinator replaces a worker with a new worker
- **THEN** it disposes the old worker before the replacement receives its first message and does not process a later message from the old worker as a result

### Requirement: The dispose tool does the deterministic part of the stop

`sai/tools/dispose.js` SHALL take one `--worker <route>,<session>[,<report-dir>]` per worker and one `--cwd <project-root>`, and per worker SHALL (1) rename its report directory to `<dir>.retired`, so `put` and `live` answer `gone` from then on and `close` later removes the renamed copy; (2) run its route's stop where it is not a native call (`claude`: none, the coordinator's `TaskStop`; `opencode`: remove the running shells of the session and of its descendant sessions through the `opencode` CLI, a shell counting as removed only when a second listing no longer shows it; `claude-routed`: `claude-dispatch.js stop`; `opencode-routed`: stop the running turn through the dispatch tool's turn lock, which works from the recorded session after a compaction); and (3) close every cache-warm chain whose `agent_session` is the worker's session, whether or not a wait of it runs, and the chain of every `wait.js warm` shell the stop removed. It SHALL print `{status, results}` with one entry `{route, session, dir, stop, chains}` per distinct worker in the order given, exit 0 for `ok`, 1 when any step failed, and 2 on a usage error (a session that is not a plain identifier, a missing `--cwd` for an opencode worker, a repeated `--cwd`, an unknown flag) with nothing changed. A refused step of one worker SHALL NOT stop the other workers. The `dispose-shells.js` tool no longer exists, and the tool's `--help` SHALL carry the statuses and examples.

#### Scenario: The directory is renamed
- **WHEN** the tool disposes a worker with a report directory
- **THEN** the directory is renamed to `<dir>.retired` and a later `put` into the old path answers `state: gone`

#### Scenario: opencode worker with running shells
- **WHEN** the tool disposes an opencode worker whose session has running shells, an armed wait included
- **THEN** it removes them, the second listing no longer shows them, the entry's `stop.status` is `removed`, and the chain of each removed `wait.js warm` shell is closed

#### Scenario: Chains close with no running wait
- **WHEN** the worker's session owns a warming chain but no wait is running at that moment
- **THEN** the tool still closes the chain by session, so `wait.js` refuses every later wait of it

#### Scenario: Several workers in one call
- **WHEN** the tool runs with several `--worker` flags
- **THEN** it prints one entry per worker in the order given, and a failure of one entry does not stop the others

#### Scenario: Malformed argument changes nothing
- **WHEN** a session id is not a plain identifier, `--cwd` is given twice, or `--cwd` is missing for an opencode worker
- **THEN** the tool exits 2 and changes nothing

### Requirement: opencode dispose cascades to descendant sessions

For an opencode worker, `dispose.js` SHALL also end the helpers of the disposed worker. When the first shell listing holds a running shell of a session other than the named ones, it SHALL read the session tree of `opencode.db` read-only through `sai/tools/opencode-db.js`, remove from that same listing the running shells of every descendant session of each named worker, and close the chain of each `wait.js warm` shell it removes. The calling session and its ancestors SHALL never be reached, so the main session's chain stays open. With no running shell outside the named sessions the tool SHALL NOT read the database. When the cascade runs, the entry SHALL carry `cascade` `{status, removed, failed, closed, close_failed}` with `status` `ok`, or `unavailable` and a `reason` when the tree cannot be read; the cascade SHALL NOT change the worker's `stop.status` or the exit code. Claude Code dispose has no cascade.

#### Scenario: Helper shells of a disposed worker
- **WHEN** the tool disposes a worker session whose child session runs an armed `wait.js warm --chain <id>` shell
- **THEN** it removes that shell, closes chain `<id>`, and reports both in the worker's `cascade`

#### Scenario: Calling session is never reached
- **WHEN** the tool runs from a session that is a descendant or an ancestor of the named worker
- **THEN** it removes no shell of the calling session or its ancestors and closes no chain of theirs

#### Scenario: Session tree cannot be read
- **WHEN** the listing holds a shell outside the named sessions and `opencode.db` is unavailable
- **THEN** the worker is disposed as before, `cascade.status` is `unavailable` with a `reason`, and `stop.status` and the exit code do not change

#### Scenario: Nothing to cascade
- **WHEN** every running shell of the listing belongs to a named session
- **THEN** the tool does not read the database and the entry carries no `cascade` field

### Requirement: One batch per dispose point

At each dispose point a coordinator SHALL issue the `dispose.js` call and the native stops in one response, on Claude Code and opencode alike, and SHALL issue no watch stop: a watch still running at that point ends by itself with `ended: closed` once `dispose.js` renames the worker's directory; at each close point every directory close and removal (`subagent-reports.js close`, `temp-root.js remove`) SHALL go in one response, one call per directory, except where `sai-state plan-close` owns them. A batch SHALL NOT hold a call that needs the result of another call of the same batch. The close sentences of the Direct Build, implement, and merge coordinators SHALL issue their stops and closes in one batch and point to `subagent-coordinator.md` for the rule.

#### Scenario: Claude Code disposes several workers at one point
- **WHEN** a Claude Code coordinator reaches a dispose point with the RED worker, the GREEN worker, and the live explorer still alive
- **THEN** it issues one `dispose.js` call naming the three and the three `TaskStop` calls in one response, and any of their watches still running ends `closed` once their directories are renamed

#### Scenario: Directory closes in one batch
- **WHEN** a completed run reaches its close point with a report directory and a run directory to remove
- **THEN** the coordinator issues `subagent-reports.js close` and `temp-root.js remove` as parallel calls in one response, one call per directory

#### Scenario: Finished worker in a batch
- **WHEN** a `TaskStop` of a batch is answered with `No task found`
- **THEN** that worker counts as disposed

### Requirement: Liveness guard of a native opencode worker

A worker that runs natively in opencode, whose in-flight turn its coordinator's stop cannot abort, SHALL run `node sai/tools/subagent-reports.js live --dir <its report dir>` before the first file write that follows a shell command, when its agent file says so (`sai/policies/subagent-worker.md` § Liveness). A report save needs no separate check: `put` answers `state: gone` for a disposed directory. On `gone` the worker SHALL write nothing, arm no cache-warm wait, and end with the stop literal of `sai/policies/cache-warming.md`. Claude Code workers and both cross-routed routes SHALL carry no guard, because their stop call ends the process. A `live` call that cannot run, or a worker without a report directory, SHALL change nothing. The guard SHALL rest on the report directory, never on HEAD movement.

#### Scenario: Disposed worker stops before writing
- **WHEN** a revived native opencode worker returns from a shell command, is about to write a file, and `live` reports `gone`
- **THEN** it writes no file, saves no report, arms no wait, and ends with the stop literal

#### Scenario: Closed run stops the worker
- **WHEN** a worker runs `put` and it answers `state: gone`
- **THEN** nothing is written, and the worker arms no wait and ends with the stop literal

#### Scenario: Claude Code worker has no guard
- **WHEN** a Claude Code worker writes a file after a shell command
- **THEN** it runs no `live` call first

#### Scenario: Guard failure does not stop the run
- **WHEN** the `live` call cannot run
- **THEN** the worker goes on unchanged

### Requirement: Dispose closes chains bound to the worker's report directory

`sai/tools/dispose.js` SHALL close each cache-warm chain whose `report_dir` is the disposed worker's report directory, in addition to the chains of its session. It SHALL pass the directory named by `--worker` as it was before the rename. This SHALL apply whether or not the chain records an `agent_session`, so a Claude Code worker, whose subagent shell has no agent id, is closed too. The closed chains SHALL appear in that worker's `chains.closed`. This path SHALL never close a main-session chain.

#### Scenario: Claude worker without an agent id
- **WHEN** the tool disposes a Claude worker whose chain records a `report_dir` and no `agent_session`
- **THEN** the chain is marked closed and listed in `chains.closed` of that worker's entry

#### Scenario: Repeated dispose changes nothing
- **WHEN** the tool disposes the same worker a second time
- **THEN** the chain stays closed and the second call changes no chain

### Requirement: Dispose names the owed TaskStop calls first

`sai/tools/dispose.js` SHALL print a `due` key as the first key of its output whenever it disposes a claude-route worker. `due` SHALL list one `TaskStop <handle>` string for each claude-route worker, in the order given. `due` is a reminder: it SHALL NOT change `status`. The key SHALL be omitted when no claude-route worker is disposed. The coordinator SHALL issue each `TaskStop` listed in `due` that it has not already issued.

#### Scenario: Mixed batch
- **WHEN** the tool disposes a claude-route worker and an opencode worker in one call
- **THEN** the output begins with `due` listing one `TaskStop` for the claude-route worker only, and `status` reflects only the step results

#### Scenario: No claude-route worker
- **WHEN** the tool disposes only opencode workers
- **THEN** the output has no `due` key

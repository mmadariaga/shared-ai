# worker-dispose Specification

## Purpose
TBD - created by archiving change subagent-cache-warming-core. Update Purpose after archive.

## Requirements

### Requirement: Dispose is a dispatcher action

Dispose SHALL be the unconditional action of a dispatcher that ends a worker or helper it created, on the handle it captured from the creation call, held from launch and never taken from worker text, without a model turn, whatever the warming setting and whatever the agent's latest `warming` diagnostic. `sai/policies/worker-lifecycle.md` SHALL be the single source of the dispose points, the stop call, and the dispose outcomes; `sai/policies/cache-warming.md` SHALL point to it and its `warming` diagnostic SHALL gate no stop: the stop call SHALL always run, and the diagnostic SHALL decide only whether the opencode `dispose` message follows a `none` listing. The stop call SHALL be, on Claude Code, `TaskStop(task_id: <captured agent ID>)`; on opencode, `node <tool-path> --session <sessionID> --cwd <project-root>` of `sai/tools/dispose-shells.js`, resolved per `sai/policies/tool-resolution.md`, with the captured `sessionID`, which removes every running shell of that session. A Claude-routed worker of an opencode coordinator SHALL instead be stopped with `claude-dispatch.js stop --session <sessionID>`, its route's own stop call, which kills the running turn's process tree and answers `stopped`, or `none` when no turn runs; that stop SHALL run in the same same-turn batch as the point's other stops, beside its `retire-handle` record, and `none` SHALL count as disposed with no `dispose` message and no `dispose-shells.js` call. `removed` SHALL be a complete dispose with no notice. Because a warming worker can sit between a wait's exit and its re-arm, `none` SHALL end nothing for it: on opencode the dispatcher SHALL keep, with each worker's handle, the `warming:` line of that worker's last real message, and when the tool reports `none` it SHALL send the message `dispose` only when that line was `warming: true`; a worker that has not sent the line yet or whose last line was `warming: false` SHALL receive no message, and that dispose SHALL be complete with no notice. When the tool reports `failed` or `unavailable`, the dispatcher SHALL print a one-line notice and send the message `dispose`. The stop call SHALL include no `session.interrupt`, neither harness SHALL send the `dispose` message before the stop call, and Claude Code SHALL never send it. One dispose SHALL also end the cache-warm wait the agent armed, with no second stop action. A dispose that finds the agent already finished or no longer existing SHALL count as success: it SHALL NOT be an obstacle, SHALL spend no attempt, and SHALL NOT be retried. Handles, and the last `warming:` line kept with each, SHALL live in conversation state, and in the run state where the caller records them (the implement segment records each worker's `handle`); a handle the run state still holds after a context compaction SHALL be disposed as the caller's card says on resume, a handle that neither the conversation nor the run state holds SHALL be skipped, and the run outcome SHALL NOT change. Any other dispose failure (a permission refusal, a failed `TaskStop`, the `dispose` fallback itself) SHALL print one notice naming the worker role and the error, and the run SHALL continue to its close and keep its outcome. Claude Code and opencode SHALL dispose at the same points and differ only in the stop call.

#### Scenario: Claude Code dispose
- **WHEN** a Claude Code coordinator disposes a worker, whatever its latest `warming` diagnostic
- **THEN** it calls `TaskStop` with the worker's captured agent ID, which also ends the worker's armed wait, and sends no `dispose` message

#### Scenario: opencode API unreachable
- **WHEN** an opencode coordinator disposes a worker and `dispose-shells.js` reports `unavailable` or `failed`
- **THEN** it prints a one-line notice and sends the message `dispose` to the worker instead, and the worker answers each later wake with the stop literal `cache warming stopped` and arms nothing

#### Scenario: Disposing a finished agent
- **WHEN** a dispatcher reaches a dispose point for an agent that already finished or no longer exists
- **THEN** the stop counts as disposed, spends no attempt, and is not retried

#### Scenario: Window expired before the dispose
- **WHEN** a dispatcher disposes an agent whose armed wait already ended because the `max` window expired
- **THEN** the result is not an obstacle, spends no attempt, and is not retried

#### Scenario: Warming off still disposes
- **WHEN** the warming setting is `off` and a coordinator reaches a dispose point for a worker whose latest message declared `warming: false`
- **THEN** the coordinator still ends the worker with the harness stop call, and on opencode a `none` listing sends no `dispose` message

#### Scenario: Dispose failure keeps the run outcome
- **WHEN** a dispose fails for a reason other than the worker having already ended
- **THEN** the coordinator prints one notice naming the worker role and the error and the run continues to its close with its outcome unchanged

#### Scenario: Lost handle is skipped
- **WHEN** a context compaction lost the handle of a worker before its dispose point and no run state records it
- **THEN** the coordinator disposes the workers whose handles it still holds and the run outcome does not change

#### Scenario: Recorded handle is disposed on resume
- **WHEN** an implement run resumes after a context compaction and its run state still records a role's last `handle`
- **THEN** the coordinator disposes that handle (its stop call and `retire-handle` in one same-turn batch) before it creates the `resume` worker of that role

#### Scenario: opencode dispose removes the worker's shells
- **WHEN** an opencode coordinator disposes a worker and `dispose-shells.js` reports `removed`, or reports `none` for a worker whose last real message did not carry `warming: true`
- **THEN** the dispose is complete, no notice is printed, and no `dispose` message is sent

#### Scenario: none listing for a warming worker
- **WHEN** an opencode coordinator disposes a worker whose last real message carried `warming: true` and `dispose-shells.js` reports `none`
- **THEN** the coordinator sends the message `dispose` with no notice, and the worker replies with the stop literal `cache warming stopped`, answers each later wake with the stop literal, and arms nothing

#### Scenario: Worker that has not sent a warming line yet
- **WHEN** an opencode coordinator disposes a worker that never sent a `warming:` line and `dispose-shells.js` reports `none`
- **THEN** the coordinator sends no `dispose` message and the dispose is complete

#### Scenario: Claude-routed worker dispose
- **WHEN** an opencode coordinator disposes a worker whose route query answered `claude`
- **THEN** it runs `claude-dispatch.js stop --session <sessionID>` in the same same-turn batch as the point's other stops and the worker's `retire-handle` record, and a `none` answer counts as disposed with no `dispose` message

### Requirement: Coordinators dispose workers at close points

Coordinators SHALL dispose every worker they create, under `sai/policies/worker-lifecycle.md` and independent of the `warming` declaration, at its last use (the point after which the coordinator sends no further message to it), when a new worker replaces it (before the replacement receives its first message; a later message from the old worker SHALL NOT be processed as a result), when the user stops the run, abandons the route, or dismisses a question the worker was waiting on (before any run or slice state is reset), and at run close before the `close` event or the closing report, in every outcome. A segment that ends inside a chain of segments SHALL be a close of its own, so its workers are disposed before the next segment starts. A worker paused on a pending `needs_input` question SHALL NOT be disposed until the answer reaches it as a continuation. Each coordinator card (implement, review, audit, spec, design, build, deep-review, merge, commit, archive, backfill, plan and its cycle, the explore Direct Build coordinator, the explore POC lane, the explore slice handling, and the explore body) SHALL state its own dispose points citing `worker-lifecycle.md`, and SHALL still resolve each worker's warming timings at every message to it under `cache-warming.md`. An executor SHALL be disposed after its result.

#### Scenario: Segment boundary in a composite run
- **WHEN** a `/sai-build` segment ends, in any outcome, and the next segment is about to start
- **THEN** the finished segment's workers are disposed before the next segment starts, whatever their `warming` declaration

#### Scenario: Pending question keeps the worker armed
- **WHEN** a worker returns `needs_input` and the coordinator escalates the question to the user
- **THEN** the coordinator does not dispose the worker until the answer is forwarded, and disposes it when the user dismisses the question or stops the run

#### Scenario: Implement close
- **WHEN** `/sai-3-implement` reaches Close step 7, in any outcome
- **THEN** the coordinator disposes the RED and GREEN workers and the live explorer before emitting the `close` event

#### Scenario: Direct Build worker hand-offs
- **WHEN** the explore Direct Build route finishes Step 6, Step 6d, and its final commit
- **THEN** the coordinator disposes the backfill worker when Step 6 completes, the implementer and the expert agent when Step 6d ends, and the archive worker once the final commit exists, because it also authors the final message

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

### Requirement: opencode shell removal tool

`sai/tools/dispose-shells.js` SHALL take one or more `--session <sessionID>` flags and one `--cwd <project-root>`, list the shells of the project directory with `opencode api GET "/api/shell?location[directory]=<URL-encoded project root>"`, keep the running shells whose `metadata.sessionID` equals a given session, remove each with `opencode api DELETE "/api/shell/<id>?location[directory]=<URL-encoded project root>"`, and list again. It SHALL always use the raw method-and-path form with the directory in the query, never the `--param` form, which the server ignores. A shell SHALL count as removed only when the second listing no longer shows it. It SHALL remove no shell of any session it was not given, except the running shells of their descendant sessions that the descendant cascade removes. A per-session `status` SHALL be `removed` when every running shell of the session was removed, `none` when the session had no running shell, `failed` when a shell is still listed after its removal or its removal was refused, and `unavailable` when the `opencode` CLI is absent or the server did not answer a listing.

With one `--session` the tool SHALL print one JSON object `{status, removed, failed, closed, close_failed}` and SHALL exit 0 for `removed` and `none` and 1 for `failed` and `unavailable`. With two or more `--session` flags it SHALL read the listing once to find the running shells, partition them by `metadata.sessionID` in the client, remove every target shell, verify with one more listing, and print the envelope `{status, results}`, where `results` holds one entry `{session, status, removed, failed, closed, close_failed}` per distinct session in the order given; the output shape SHALL follow the number of `--session` flags, so a session named twice yields one entry inside the envelope. The top `status` SHALL be the worst entry, in the order `unavailable` > `failed` > `removed` > `none`, and SHALL set the exit code as for a single session. A refused removal in one session SHALL NOT stop the removals of the other sessions, and each entry SHALL carry its own status.

The tool SHALL read each running shell's launch line from the listing's `command` field and SHALL split it into arguments with a quote-aware tokenizer (double and single quotes group one argument, and either path separator stays literal). A shell whose arguments hold one whose base name is `wait.js`, followed by `warm`, SHALL be a cache-warm shell; its chain id SHALL be the value of `--chain <id>`, or the `chain` of the state that the `--state <token>` value decodes to through the decoder `wait.js` exports. After the removal, and whatever its outcome, the tool SHALL close each distinct chain of a session's removed cache-warm shells once, through the `closeChain` export of the installed `wait.js` module located through `resolveGlobalRoot('opencode')`. A close answered `closed` or `already-closed` SHALL be listed in `closed`; any other answer, a missing `close` export, or a thrown error SHALL be listed in `close_failed`. A shell that is not a cache-warm shell, a listing entry without a `command`, and a `--state` token that does not decode SHALL close no chain. The close SHALL NOT change `status` or the exit code.

It SHALL validate every argument before any removal and SHALL exit 2 with a usage error, removing nothing, for a session id that is not a plain identifier, a missing `--cwd`, a repeated `--cwd`, or an unknown flag. `--session` SHALL be the only flag that accepts several values. The existing `sai-tools` projection SHALL install it with no new shell grant, and `sai/policies/tool-resolution.md` SHALL list it among the resolvable tools. Its tests SHALL stub the `opencode` CLI and the `wait.js` module.

#### Scenario: Worker with running shells
- **WHEN** the tool runs for a session that has running shells, its armed cache-warm wait included
- **THEN** it removes each of them, the second listing no longer shows them, and it prints `removed` with their ids

#### Scenario: Worker with no running shell
- **WHEN** the tool runs for a session that has no running shell
- **THEN** it removes nothing and prints `none` with exit 0

#### Scenario: Shell still listed after removal
- **WHEN** a removed shell still appears in the second listing
- **THEN** the tool prints `failed` with that shell's id and exits 1

#### Scenario: Server unreachable
- **WHEN** the `opencode` CLI is absent or the server does not answer the listing
- **THEN** the tool prints `unavailable` and exits 1

#### Scenario: Shell of another session
- **WHEN** the listing holds running shells of other sessions that are not descendants of a named session
- **THEN** the tool leaves them running

#### Scenario: Several sessions share two listings
- **WHEN** the tool runs with two `--session` values that both have running shells
- **THEN** it lists the shells once, removes the shells of both sessions, verifies with one more listing, and prints `{status, results}` with one entry per session in the order given

#### Scenario: Worst entry sets the top status
- **WHEN** one envelope entry is `failed` and another is `removed`
- **THEN** the top `status` is `failed` and the tool exits 1

#### Scenario: Failure isolated to one session
- **WHEN** the removal of a shell of one session is refused in a multi-session call
- **THEN** the other sessions' shells are still removed and each entry reports its own status

#### Scenario: Session named twice
- **WHEN** the tool runs with the same `--session` value twice
- **THEN** it prints the envelope with one entry for that session

#### Scenario: Malformed argument removes nothing
- **WHEN** one of several `--session` values is not a plain identifier, or `--cwd` is given twice
- **THEN** the tool exits 2 with a usage error and removes no shell

#### Scenario: Removed warm shell closes its chain
- **WHEN** a removed shell's `command` is `wait.js warm --chain <id>` or `wait.js warm --state <token>` whose state names chain `<id>`
- **THEN** the tool closes chain `<id>` after the removal and lists it in `closed`

#### Scenario: Quoted path with spaces
- **WHEN** the `command` names `wait.js` through a quoted Windows path that contains spaces
- **THEN** the tool still recognizes the cache-warm shell and closes its chain

#### Scenario: Two shells of the same chain
- **WHEN** two removed shells of a session name the same chain
- **THEN** the tool closes that chain once and lists it once in `closed`

#### Scenario: Shell that is not a warm wait
- **WHEN** a removed shell runs another command, such as `subagent-reports.js watch`, or its listing entry has no `command`
- **THEN** the tool removes it as before and closes no chain

#### Scenario: Warm shell that survives the removal
- **WHEN** a cache-warm shell is still listed after its removal
- **THEN** the tool prints `failed` and still closes that shell's chain

#### Scenario: Failed close leaves the status
- **WHEN** the close of a chain fails
- **THEN** the chain is listed in `close_failed`, and `status` and the exit code stay those of the removal

#### Scenario: No running shell closes no chain
- **WHEN** the session has no running shell
- **THEN** the tool prints `none` with empty `closed` and `close_failed` lists

### Requirement: Same-turn batch at dispose and close points

`sai/policies/worker-lifecycle.md` SHALL be the single source of the same-turn batch: independent tool calls issued together in one model response. At each dispose point a coordinator SHALL issue every stop, every `subagent-reports.js retire-handle` call, and the stop of every report watch that ends with that point (the watch of a report directory ends at the dispose of its last live worker, `sai/policies/worker-report-receiver.md` § Undelivered reports, **Watch lifetime**) in one same-turn batch, and at each close point every directory close and removal of that point (`subagent-reports.js close`, `temp-root.js remove`) in one same-turn batch, on Claude Code and opencode alike. On Claude Code the batch SHALL hold one `TaskStop` call per worker; on opencode it SHALL hold one `dispose-shells.js` call with one `--session` per worker to dispose. The batch SHALL also hold one `retire-handle` call per disposed worker that holds a report directory, independent of its stop call. Directory closes and removals SHALL stay one call per directory. A batch SHALL NOT hold a call that needs the result of another call of the same batch. A `TaskStop` answered with `No task found` SHALL count as a result, and that worker SHALL count as disposed. When a call of a batch returns cancelled or without a result, the coordinator SHALL re-issue that call alone in the next turn; the point SHALL be complete only when every stop and close of it has a result, and a cancellation SHALL NOT be an obstacle attempt. On opencode the `dispose` message fallback SHALL stay per worker and SHALL read that worker's own entry of the envelope. The close sentences of `sai/commands/explore/direct-build-coordinator.md`, `sai/commands/implement/coordinator.md`, and `sai/commands/merge/coordinator.md` SHALL issue their stops, closes, and removals in one same-turn batch and point to `worker-lifecycle.md` for the rule. The Plan run's stop calls SHALL issue in one same-turn batch at each dispose point of `sai/commands/plan/cycle.md`, and its directory closes and removals SHALL be owned by `sai-state plan-close` instead of the coordinator.

#### Scenario: Claude Code disposes several workers at one point
- **WHEN** a Claude Code coordinator reaches a dispose point with the RED worker, the GREEN worker, and the live explorer still alive
- **THEN** it issues the three `TaskStop` calls in one model response

#### Scenario: opencode disposes several workers with one call
- **WHEN** an opencode coordinator reaches a dispose point with two workers still alive
- **THEN** it runs one `dispose-shells.js` call with both captured `sessionID` values and reads each worker's status from its own envelope entry

#### Scenario: Watch stop joins the dispose batch
- **WHEN** a coordinator disposes the last live worker of a report directory
- **THEN** the stop of that directory's report watch is issued in the same model response as the worker's stop call and `retire-handle`, before the directory is closed

#### Scenario: Directory closes in one batch
- **WHEN** a completed run reaches its close point with a report directory and a run directory to remove
- **THEN** the coordinator issues `subagent-reports.js close` and `temp-root.js remove` as parallel calls in one model response, one call per directory

#### Scenario: Cancelled call in a batch
- **WHEN** one call of a same-turn batch returns cancelled or without a result
- **THEN** the coordinator re-issues that call alone in the next turn, the point is complete only after it has a result, and no obstacle attempt is spent

#### Scenario: Finished worker in a batch
- **WHEN** a `TaskStop` of a same-turn batch is answered with `No task found`
- **THEN** that worker counts as disposed and the call is not re-issued

#### Scenario: Per-worker fallback from the envelope
- **WHEN** an opencode envelope entry reports `none` for a worker whose last real message carried `warming: true`, or `failed` or `unavailable` for any worker
- **THEN** the coordinator sends the message `dispose` to that worker only, after a one-line notice for `failed` or `unavailable`

#### Scenario: Retire calls share the dispose batch
- **WHEN** a coordinator reaches a dispose point with two workers that each hold a report directory
- **THEN** it issues both stop calls and both `subagent-reports.js retire-handle` calls in one model response

### Requirement: Coordinators retire the handle of a replaced or disposed worker

`sai/policies/worker-lifecycle.md` SHALL require that every replacement and every dispose of a worker that holds a report directory also records that worker's handle as retired, with `node <tool-path> retire-handle --dir <report-dir> --handle <handle>` of `sai/tools/subagent-reports.js`, resolved per `sai/policies/tool-resolution.md`. The handle SHALL be the one the coordinator captured when it created the worker: the agent ID on Claude Code, the `sessionID` on opencode. The call SHALL run in the same same-turn batch as the worker's stop call and before the report directory is closed. A coordinator that fetches `worker-lifecycle.md` SHALL inherit the call from that policy without restating it. When the harness exposes no readable handle to the worker's shell, the record SHALL have no effect on `put`, and the run SHALL be unchanged.

#### Scenario: Replaced worker is retired before the directory closes
- **WHEN** a coordinator replaces a worker that holds a report directory
- **THEN** it runs `subagent-reports.js retire-handle` with that worker's captured handle in the batch of the stop call, before the report directory is closed

#### Scenario: Revived worker cannot save a report
- **WHEN** a worker whose handle was retired is revived by its harness and runs `subagent-reports.js put` in its report directory with a readable session
- **THEN** the put is refused and writes nothing

#### Scenario: Unreadable handle keeps the run unchanged
- **WHEN** a coordinator retires a worker whose shell exposes no readable harness session
- **THEN** the record is written, a later `put` from that worker is not refused, and the run outcome does not change

### Requirement: Worker liveness guard before writing

`sai/policies/worker-lifecycle.md` § Worker side SHALL require that a worker that holds a report directory (the `--report-dir` line of its task) runs `node <tool-path> live --dir <report-dir>` of `sai/tools/subagent-reports.js` before the first file write that follows a shell command. A report save SHALL need no separate check: `subagent-reports.js put` SHALL refuse it with the same machine-readable `state: retired` or `state: gone`, checked before any validation, and the worker SHALL then end the same way. On `retired` or `gone` the worker SHALL write no file, save no report, arm no cache-warm wait, and end with one stop line, the stop literal of `sai/policies/cache-warming.md`. On `live` the worker SHALL go on. A worker without a report directory, and a `live` call that cannot run, SHALL change nothing: the guard SHALL NOT stop a run on its own failure. Read-only commands before that first check SHALL stay allowed. The guard SHALL rest on the report directory and the retired-handle record, never on HEAD movement, so a coordinator that commits while other workers keep working stops no healthy worker.

#### Scenario: Retired worker stops before writing
- **WHEN** a revived worker returns from a shell command, is about to write a file, and `subagent-reports.js live` reports `retired`
- **THEN** it writes no file, saves no report, arms no wait, and ends with the stop literal

#### Scenario: Closed run stops the worker
- **WHEN** a worker saves a report and `subagent-reports.js put` answers `state: gone` because the report directory was closed
- **THEN** nothing is written, and the worker writes nothing more, arms no wait, and ends with the stop literal

#### Scenario: No live call before a report save
- **WHEN** a worker is about to save a report
- **THEN** it runs `put` with no `live` call first, and a `state: retired` answer ends it as the guard does

#### Scenario: Live worker continues
- **WHEN** `subagent-reports.js live` reports `live`
- **THEN** the worker writes its file as before

#### Scenario: Guard failure does not stop the run
- **WHEN** the `live` call cannot run, or the worker holds no report directory
- **THEN** the worker goes on unchanged

### Requirement: opencode dispose cascades to descendant sessions

On opencode, `sai/tools/dispose-shells.js` SHALL also end the helpers of a disposed worker. When the first shell listing holds a running shell of a session other than the named ones, the tool SHALL read the session tree of `opencode.db` read-only through `sai/tools/opencode-db.js` (`parent_id` of `session_v2`), SHALL remove, from that same listing, the running shells of every descendant session of each named session (children, grandchildren, and so on), and SHALL close the cache-warm chain of each `wait.js warm` shell it removes, as it does for a named session. The calling session (`OPENCODE_SESSION_ID`) and its ancestors SHALL never be reached by the cascade, so the main session's chain stays open. With no running shell outside the named sessions the tool SHALL NOT read the database, and its result SHALL carry no `cascade` field.

When the cascade runs, each per-session result SHALL carry `cascade`: `{status, removed, failed, closed, close_failed}`, with `status` `ok`, or `unavailable` with a `reason` when the session tree cannot be read (no database, no `node:sqlite`, or an unsupported schema). The cascade SHALL NOT change a named session's `status` or the exit code: a descendant shell still listed after its removal SHALL be reported in `cascade.failed` only, and a descendant session with no running shell SHALL NOT be a failure. `sai/policies/worker-lifecycle.md` § Stop call SHALL be the single source of the cascade, and `sai/policies/cache-warming.md` § Dispose SHALL state that the descendants' shells and chains end too. Claude Code dispose SHALL be unchanged: it has no cascade.

#### Scenario: Helper shells of a disposed worker
- **WHEN** the tool disposes a worker session whose child session runs an armed `wait.js warm --chain <id>` shell
- **THEN** it removes that shell from the same listing, closes chain `<id>`, and reports both in the worker's `cascade`

#### Scenario: Calling session is never reached
- **WHEN** the tool runs from a session that is a descendant of, or an ancestor of, the named worker
- **THEN** it removes no shell of the calling session or its ancestors and closes no chain of theirs

#### Scenario: Session tree cannot be read
- **WHEN** the listing holds a shell outside the named sessions and `opencode.db` or `node:sqlite` is unavailable
- **THEN** the named session is disposed as before, its `cascade.status` is `unavailable` with a `reason`, and its `status` and the exit code do not change

#### Scenario: Nothing to cascade
- **WHEN** every running shell of the listing belongs to a named session
- **THEN** the tool does not read the database and its result carries no `cascade` field

#### Scenario: Descendant shell that survives the removal
- **WHEN** a descendant shell is still listed after its removal
- **THEN** it is listed in `cascade.failed`, and the named session's `status` and the exit code stay those of its own shells

#### Scenario: Several workers in one call
- **WHEN** the tool runs with several `--session` flags and their descendants have running shells
- **THEN** each entry of `results` reports the descendant shells it removed and the chains it closed, with one shared listing

#### Scenario: Claude Code has no cascade
- **WHEN** a Claude Code coordinator disposes a worker with `TaskStop`
- **THEN** no descendant cascade runs, and the worker's helpers arm no wait because the worker sent them no warming switch

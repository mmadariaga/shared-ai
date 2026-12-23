# opencode-subagent-calls Specification

## Purpose
TBD - created by archiving change opencode-v2-subagent-only. Update Purpose after archive.

## Requirements

### Requirement: opencode instructions create subagents with the v2 subagent tool in background mode
Every installable opencode instruction that creates a subagent SHALL use the opencode v2 `subagent` tool as `subagent(agent: <agent>, description: <role label>, prompt: <prompt>, background: true)`, and SHALL NOT name the opencode v1 `task` tool or `task_id`, except that a worker whose opencode agent file carries `harness: claude` is created through `claude-dispatch.js start` as `sai/policies/claude-dispatch.md` says, with the same first message and without the native `subagent` call. The `description` SHALL be a short fixed role label: `{{phase}} worker` in the opencode worker binding template, and the agent name (`budget-explorer`, `budget-executor`, `budget-subagent`) in the opencode budget skills. The dispatcher SHALL capture the `sessionID` the call returns as the subagent's handle.

#### Scenario: Binding template creates the worker in the background
- **WHEN** the opencode standalone worker binding template is rendered for a worker
- **THEN** its `opencode` route create call is `subagent(agent: "<worker name>", description: "<phase> worker", prompt: "<first message>", background: true)`, the coordinator's first message carrying the task, and the returned `sessionID` is the worker's handle for the run

#### Scenario: Claude-routed worker is created through its route
- **WHEN** the opencode standalone worker binding queries the route of a worker and it answers `claude`
- **THEN** the first message is written to a message file in the worker's own report directory and `claude-dispatch.js start` runs, writing the UUID it chooses to `<file>.session` before the turn launches, which is the worker's handle from launch

#### Scenario: Budget skill names the v2 dispatch
- **WHEN** an opencode `budget-explorer`, `budget-executor`, or `budget-subagent` skill is read by a dispatcher
- **THEN** it names `subagent(agent: "<agent name>", description: "<agent name>", prompt: <prompt>, background: true)` and no `task` tool call

### Requirement: opencode continuations reuse the creation agent and the captured sessionID
Every opencode continuation SHALL be `subagent(agent: <agent used at creation>, description: <role label>, sessionID: <captured sessionID>, prompt: <message>, background: true)` on the `opencode` route, and a new `claude-dispatch.js continue --session <captured sessionID>` turn on the `claude` route. A continuation without `agent` SHALL be treated as invalid. A dispatcher SHALL continue an opencode subagent only after that subagent's turn has ended (its completion notification), and SHALL NOT sleep, poll, or continue a subagent whose last status is `running`, with two exceptions: a report received through `ended: delivered` counts as an ended turn, valid or not, as `sai/policies/subagent-coordinator.md` § Continue states; and, as the opencode standalone worker binding template states, a `running` notification whose background work is only the worker's own `wait.js warm` marks an ended turn. The ping of `sai/policies/subagent-coordinator.md` § Watch is the one message sent while a turn may still run. A continuation whose result names another session SHALL make the coordinator stop that session with `dispose.js` and resend once to the captured handle; a second time is an obstacle of the step under `sai/policies/obstacle-escalation.md`. A Claude-routed worker is continued only after the dispatch shell of its earlier turn completed or the report of that turn was received through `ended: delivered`, as `sai/policies/claude-dispatch.md` § Continue states.

#### Scenario: Worker continuation carries agent and sessionID

- **WHEN** an opencode coordinator sends a task message to a worker it created
- **THEN** it calls `subagent` with the same `agent` used at creation, the captured `sessionID`, and `background: true`, or runs the new `continue` turn of the worker's recorded Claude route

#### Scenario: No continuation while the subagent is running

- **WHEN** an opencode subagent's last status is `running` with background work other than its own `wait.js warm`, its completion notification has not arrived, and no report of that turn was received through `ended: delivered`
- **THEN** the dispatcher sends it no continuation and does not poll it

#### Scenario: A worker running only its cache-warm wait has ended its turn

- **WHEN** an opencode worker's `running` notification lists only `wait.js warm` commands as background work
- **THEN** the coordinator receives the worker's expected file and may continue it

#### Scenario: A continuation that reaches another session is resent once

- **WHEN** the result of a continuation names a session other than the captured one
- **THEN** the coordinator stops that session with `dispose.js` and resends the message once to the captured handle

#### Scenario: Claude-routed worker continuation uses its route

- **WHEN** the OpenCode coordinator continues a worker whose route query answered `claude`
- **THEN** it runs a new `claude-dispatch.js continue` turn instead of a `subagent` continuation

### Requirement: Background completion notifications are matched by sessionID
An opencode dispatcher SHALL await each background subagent's completion notification on its own turn, and SHALL dispatch in the background only from a main agent, routed SAI coordinator, or routed SAI worker whose lifetime outlives the child. When several opencode subagents are started in one turn, each SHALL be tracked by its own `sessionID`, and each completion notification SHALL be matched to its subagent by that `sessionID`, in any arrival order. A worker that dispatches its own helper SHALL wait for the helper's completion notification within its own turn before returning its result.

#### Scenario: Parallel audit workers settle in any order
- **WHEN** `/sai-deep-review` creates several opencode audit workers in one turn
- **THEN** each worker is tracked by its own `sessionID` and each completion notification is matched to its worker by that `sessionID`, whatever order they arrive in

#### Scenario: Backfill worker waits for its conflict-scan helper
- **WHEN** the backfill worker dispatches its `budget-explorer` conflict scan in the background
- **THEN** it waits for the helper's completion notification within its own turn and uses the result only after it has arrived

### Requirement: Disposing or stopping an opencode subagent goes through the dispose tool
Disposing an opencode-native worker SHALL be one `sai/tools/dispose.js --worker opencode,<sessionID>,<report dir> --cwd <project-root>` call at the points of `sai/policies/subagent-coordinator.md` § Dispose, whatever the warming setting: it renames the worker's report directory, removes the running shells of its session and of its descendants' sessions, and closes its cache-warm chains by session. No `dispose` message is sent. Because opencode cannot abort a child session's in-flight turn, a native opencode worker SHALL check `subagent-reports.js live` before its first file write after a shell command, and SHALL write nothing and end on `gone`. When the user abandons a running explore route, the session SHALL dispose a still-running worker the same way.

#### Scenario: Dispose through the dispose tool
- **WHEN** an opencode coordinator disposes a native worker
- **THEN** it runs one `dispose.js` call naming the worker's route, captured `sessionID`, and report directory, and sends the worker no message

#### Scenario: A revived turn writes nothing
- **WHEN** a disposed opencode worker's in-flight turn resumes and is about to write a file after a shell command
- **THEN** its `live` check answers `gone` and it writes nothing and ends

# claude-continuation-timing Specification

## Purpose
TBD - created by archiving change claude-continuation-after-turn-end. Update Purpose after archive.

## Requirements

### Requirement: Claude Code continues a subagent only after its turn has ended

On Claude Code, a coordinator or dispatcher SHALL send each continuation (`SendMessage` to the captured agent ID) to a routed worker, a budget helper, or the `/sai-explore` explorer only after that subagent's `completed` task notification, matched by task ID, as `sai/policies/subagent-coordinator.md` § Continue and the Claude Code binding's § Continue state. A report received through `ended: delivered` counts as an ended turn, valid or not, so the continuation may follow at once. A `completed` notification whose summary says the agent waits on its own background work, such as its armed cache-warm wait, SHALL end the turn. The optimistic send, its rejection signal, and its resend rules are retired. The ping of § Watch is the one message a coordinator sends while a worker's turn may still run. Dispatchers SHALL NOT sleep or poll while waiting, and another agent's notification SHALL release nothing.

#### Scenario: Continuation after the completed notification

- **WHEN** a Claude Code coordinator has a next message for a worker whose handback arrived
- **THEN** it sends the message after the worker's `completed` notification, and not before, unless the report was received through `ended: delivered`

#### Scenario: Agent waiting on its cache-warm wait

- **WHEN** the `completed` notification of a worker says the worker is waiting on its own background work
- **THEN** the coordinator treats the turn as ended

#### Scenario: Parallel agents

- **WHEN** two budget helpers run at once and the `completed` notification of one arrives
- **THEN** that notification releases a continuation of that helper only

#### Scenario: Continuation after a delivered report

- **WHEN** a watch ends `delivered` and the report is received, and the coordinator has a next message for that worker
- **THEN** the coordinator sends the message at once, without waiting for the `completed` notification

### Requirement: Stop calls and opencode dispatch keep their current rules

A stop call at a dispose point (`TaskStop`) SHALL NOT be a continuation and SHALL NOT wait for a notification. opencode as the main harness, and agents routed through `opencode-dispatch.js`, SHALL keep their rule of continuing a subagent only after its turn has ended, or after a report received through `ended: delivered`, which counts as an ended turn. For agents routed through `opencode-dispatch.js`, that rule SHALL be enforced by the tool's per-session turn lock: a `continue` while an earlier turn of the same session still runs SHALL send nothing and answer `status: busy` at exit 3, and the coordinator SHALL resend the same message once after the earlier turn's completion notification, as `sai/policies/opencode-dispatch.md` § Continue states. A `busy` answer from a cross-route worker keeps the rule its binding gives. A Claude-routed worker of an opencode coordinator SHALL follow the same wait, as `sai/policies/claude-dispatch.md` § Continue states: its next message is a new `continue` turn started only after the dispatch shell of the earlier turn completed or the report of that turn was received through `ended: delivered`, and a `busy` answer is resent once after that shell's completion notification. The opencode dispatch sources `sai/orchestration/workers/bindings/opencode/standalone-worker-template.md` and `skills/opencode/budget-*/SKILL.md` SHALL keep their dispatch rules, except that the standalone worker template adds the inverse route query of `sai/policies/claude-dispatch.md`; the budget skills SHALL stay unchanged. The worker contracts and the first message each worker is created with SHALL stay unchanged.

#### Scenario: Dispose without waiting

- **WHEN** a Claude Code coordinator reaches a dispose point for a worker whose `completed` notification has not arrived
- **THEN** it issues the `TaskStop` without waiting for the notification

#### Scenario: opencode-routed agent

- **WHEN** a Claude Code coordinator continues an agent whose route query answered `opencode`
- **THEN** the continuation follows `sai/policies/opencode-dispatch.md` § Continue: a new `continue` turn started only after the earlier turn has ended or the report of that turn was received through `ended: delivered`, and a `busy` answer of the turn lock resent once after that turn's completion notification

#### Scenario: opencode main harness

- **WHEN** an opencode coordinator continues a worker it created
- **THEN** it sends the continuation only after the worker's completion notification has arrived, or after the report was received through `ended: delivered`

#### Scenario: Claude-routed worker continuation waits for its shell

- **WHEN** an opencode coordinator continues a Claude-routed worker
- **THEN** it runs the next `continue` turn only after the earlier turn's dispatch shell completed or the report of that turn was received through `ended: delivered`, and a `busy` answer is resent once after that shell's completion notification

### Requirement: Every native continuation checks the returned identifier

Each harness binding's § Continue SHALL state the handle check once, beside its exact continuation call: continue only with that call; when its result names another agent or session than the captured handle, stop that stray agent or session (Claude Code `TaskStop`; opencode `dispose.js --worker opencode,<session> --cwd <project-root>`) and resend once to the captured handle; a second time SHALL be an obstacle of the step under `sai/policies/obstacle-escalation.md`. A stray session SHALL get no report-directory rename and no warming bookkeeping of its own.

#### Scenario: A continuation reaches a stray session
- **WHEN** a native continuation's result names a session other than the captured handle
- **THEN** the dispatcher stops that session and resends the message once to the captured handle

#### Scenario: A second stray continuation
- **WHEN** the resend also names another session
- **THEN** the step's obstacle handling applies

### Requirement: Creation and explicit-session continuations keep their behavior

Subagent creation — the first dispatch, which carries the first task, and a replacement — SHALL stay outside the handle check, because the identifier it returns is the new handle. A continuation that passes the session explicitly to `claude-dispatch.js continue --session` or `opencode-dispatch.js continue --session` SHALL be unchanged, because the tool already requires the session.

#### Scenario: A replacement is created
- **WHEN** a dispatcher creates a replacement subagent
- **THEN** the identifier it returns is the new handle and no handle check applies

#### Scenario: An explicit-session continuation
- **WHEN** a dispatcher continues a subagent through `claude-dispatch.js continue --session` or `opencode-dispatch.js continue --session`
- **THEN** the handle check does not apply

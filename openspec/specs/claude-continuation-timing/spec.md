# claude-continuation-timing Specification

## Purpose
TBD - created by archiving change claude-continuation-after-turn-end. Update Purpose after archive.

## Requirements

### Requirement: A completed notification ends the turn whatever its background work

While a Claude Code coordinator waits for the `completed` notification of a rejected turn, a `completed` notification whose summary says the agent is waiting on its own background work, such as its armed cache-warm wait, SHALL end the turn: the coordinator SHALL resend the message without waiting for that background work to finish. A `completed` notification that says the agent has not reported yet SHALL NOT be a result: the coordinator SHALL send no message because of it and SHALL keep waiting for the handback under the recovery rules that already apply.

#### Scenario: Agent waiting on its cache-warm wait
- **WHEN** the `completed` notification of a worker's rejected turn says the worker is waiting on its own background work
- **THEN** the coordinator resends the message without waiting for that background work

#### Scenario: Notification without a handback
- **WHEN** a `completed` notification says the worker has not reported yet
- **THEN** the coordinator sends no message because of it and keeps waiting for the handback

### Requirement: Notifications are matched by task ID

When several Claude Code agents run at once, each rejected continuation SHALL wait only for the `completed` notification of its own agent, matched by task ID, and another agent's notification SHALL release nothing. Dispatchers SHALL NOT sleep or poll while waiting.

#### Scenario: Parallel agents
- **WHEN** two budget helpers run at once, the message to one of them is rejected, and the `completed` notification of the other arrives
- **THEN** that notification releases no resend, and the rejected helper waits for its own notification

### Requirement: Stop calls and opencode dispatch keep their current rules

A stop call at a dispose point (`TaskStop`) SHALL NOT be a continuation and SHALL NOT wait for a notification. opencode as the main harness, and agents routed through `opencode-dispatch.js`, SHALL keep their rule of continuing a subagent only after its turn has ended. For agents routed through `opencode-dispatch.js`, that rule SHALL be enforced by the tool's per-session turn lock: a `continue` while an earlier turn of the same session still runs SHALL send nothing and answer `status: busy` at exit 3, and the coordinator SHALL resend the same message once after the earlier turn's completion notification, as `sai/policies/opencode-dispatch.md` § Continue states. A Claude-routed worker of an opencode coordinator SHALL follow the same wait, as `sai/policies/claude-dispatch.md` § Continue states: its next message is a new `continue` turn started only after the dispatch shell of the earlier turn completed, and a `busy` answer is resent once after that shell's completion notification. The opencode dispatch sources `sai/orchestration/workers/bindings/opencode/standalone-worker-template.md` and `skills/opencode/budget-*/SKILL.md` SHALL keep their dispatch rules, except that the standalone worker template adds the inverse route query of `sai/policies/claude-dispatch.md`; the budget skills SHALL stay unchanged. The worker contracts and the ready prompt SHALL stay unchanged.

#### Scenario: Dispose without waiting
- **WHEN** a Claude Code coordinator reaches a dispose point for a worker whose `completed` notification has not arrived
- **THEN** it issues the `TaskStop` without waiting for the notification

#### Scenario: opencode-routed agent
- **WHEN** a Claude Code coordinator continues an agent whose route query answered `opencode`
- **THEN** the continuation follows `sai/policies/opencode-dispatch.md` § Continue: a new `continue` turn started only after the earlier turn has ended, and a `busy` answer of the turn lock resent once after that turn's completion notification

#### Scenario: opencode main harness
- **WHEN** an opencode coordinator continues a worker it created
- **THEN** it sends the continuation only after the worker's completion notification has arrived

#### Scenario: Claude-routed worker continuation waits for its shell
- **WHEN** an opencode coordinator continues a Claude-routed worker
- **THEN** it runs the next `continue` turn only after the earlier turn's dispatch shell completed, and a `busy` answer is resent once after that shell's completion notification

### Requirement: Claude Code continuations use an optimistic send

On Claude Code, a coordinator or dispatcher SHALL send each continuation (`SendMessage` to the captured agent ID) to a routed worker, a budget helper, or the `/sai-explore` explorer as an optimistic send: as soon as the subagent's handback (`event: ready`, a report reference, or a helper's text) arrives, without waiting for the subagent's `completed` notification. This covers the task after `ready`, a later step brief, a fix round, and a follow-up search to a helper. A `completed` notification that arrives after an accepted optimistic send SHALL NOT be a result and SHALL trigger no message.

#### Scenario: Task sent on the ready handback
- **WHEN** a Claude Code coordinator receives a worker's `event: ready` and the `completed` notification of that turn has not arrived
- **THEN** it sends the task to that worker with `SendMessage` at once

#### Scenario: Late notification after an accepted send
- **WHEN** the `completed` notification of a subagent's earlier turn arrives after the coordinator's optimistic send was answered normally
- **THEN** the coordinator sends nothing because of that notification

### Requirement: A rejected continuation is resent once after its completed notification

A continuation SHALL be rejected when the subagent's reply repeats its previous handback (`event: ready` again, or a report reference the coordinator already accepted) instead of answering the new message. After a rejected continuation, the Claude Code coordinator SHALL wait for the `completed` notification (`task-notification` with `status: completed`, whatever its summary) of the turn that returned the repeated reply, matched to the subagent by task ID, and SHALL send the same message again once. When that notification has already arrived by the time the rejection is read, the coordinator SHALL resend at once. A second rejection of the same message SHALL be an obstacle of the current step under `sai/policies/obstacle-escalation.md`, with its existing budget, and a helper whose message is rejected twice SHALL count as a failed helper dispatch. When the `completed` notification of a rejected turn never arrives, the run SHALL wait under the recovery rules that already apply (the report watch for workers, the obstacle budget); no timer, wake process, or tool subcommand SHALL be added.

#### Scenario: Repeated ready after the task
- **WHEN** a worker answers the task message with `event: ready` again and the `completed` notification of that turn has not arrived
- **THEN** the coordinator waits for that notification, matched by task ID, and sends the same task message once more

#### Scenario: Notification already arrived
- **WHEN** the `completed` notification of the rejected turn has already arrived when the coordinator reads the rejection
- **THEN** the coordinator resends the same message at once

#### Scenario: Second rejection
- **WHEN** the resent message is rejected again
- **THEN** the coordinator handles it as an obstacle of the current step under `sai/policies/obstacle-escalation.md`, or counts a helper as a failed helper dispatch

### Requirement: Claude Code continuation timing has a single source

The Claude Code continuation timing (the optimistic send, the rejection signal, the single resend after the matching `completed` notification, the second-rejection obstacle, the continuation handle check, and the opencode exception) SHALL be stated once, in the `## Continuation timing` section of `sai/policies/worker-lifecycle.md`. The `## Continue` section of `sai/orchestration/workers/bindings/claude/standalone-worker-template.md`, the `## Dispatch mode` section of `skills/claude/budget-explorer/SKILL.md`, `skills/claude/budget-executor/SKILL.md`, and `skills/claude/budget-subagent/SKILL.md`, the Claude Code continuation of the explorer two-phase startup in `sai/commands/explore/steps/explorer-dispatch.md`, and the Claude Code continuation of `sai/commands/implement/coordinator.md`, `sai/commands/review/coordinator.md`, `sai/commands/audit/coordinator.md`, and `sai/commands/plan/cycle.md` SHALL point to that section and SHALL NOT restate a completed-notification gate. The Claude Code and opencode standalone worker binding templates, the `budget-*` skills of both harnesses, and `sai/commands/explore/steps/explorer-dispatch.md` SHALL NOT restate the continuation handle check. A test SHALL check this single sourcing, including a no-restatement assertion for each of those handle-check sites.

#### Scenario: Claude Code site points to the section
- **WHEN** one of the listed Claude Code dispatch sites is read
- **THEN** it names `sai/policies/worker-lifecycle.md` § Continuation timing and carries no completed-notification gate of its own

#### Scenario: Coordinators keep the opencode wait
- **WHEN** the implement, review, or audit coordinator, or the plan cycle, describes how it continues a worker
- **THEN** it points to § Continuation timing for Claude Code and keeps "after the worker's completion notification has arrived" for opencode only

#### Scenario: Dispatch sites do not restate the handle check
- **WHEN** a standalone worker binding template, a `budget-*` skill of either harness, or `sai/commands/explore/steps/explorer-dispatch.md` is read
- **THEN** it carries no rule comparing a continuation's returned identifier with the captured handle

### Requirement: Every native continuation checks the returned identifier

Every harness-native continuation to a worker, a helper, or the `/sai-explore` explorer SHALL compare the identifier the call returns with the handle the dispatcher captured at creation, on Claude Code and opencode alike. A call meant as `SendMessage` or as the `subagent` call with `sessionID` SHALL be a continuation whatever form it takes, an `Agent` call in place of `SendMessage` or a `subagent` call without `sessionID` included. A call result that names no identifier SHALL count as a match, and a match SHALL change nothing. With several subagents running at once, each continuation SHALL be compared only with the handle of its own subagent.

#### Scenario: Continuation returns the captured handle
- **WHEN** a continuation returns the identifier the dispatcher captured at creation
- **THEN** nothing changes

#### Scenario: Malformed continuation call
- **WHEN** a dispatcher continues a subagent with an `Agent` call in place of `SendMessage`, or with a `subagent` call without `sessionID`
- **THEN** the call is a continuation and its returned identifier is compared with the captured handle

#### Scenario: Call result names no identifier
- **WHEN** a continuation call returns a result that names no identifier
- **THEN** it counts as a match and changes nothing

#### Scenario: Parallel subagents
- **WHEN** several subagents run at once
- **THEN** each continuation is compared only with the handle of its own subagent

### Requirement: A stray session is stopped in the response that detects it

On a mismatch the returned session is a stray session. The dispatcher SHALL stop it in the same response that reads the call result, before any other action, with the call of `sai/policies/worker-lifecycle.md` § Stop call and, when a report directory exists, its `retire-handle` record in the same batch, both naming the stray session's identifier in place of the captured handle. On opencode, the `warming:` value that § Stop call reads for the stray session SHALL be the one of the reply that call returned. The captured handle SHALL be neither stopped nor retired, and no message or report of the stray session SHALL be processed as a result.

#### Scenario: Continuation lands in a new session
- **WHEN** a continuation returns an identifier other than the captured handle
- **THEN** the dispatcher stops the returned session in the same response, through the call of § Stop call and a `retire-handle` record in the same batch

#### Scenario: Captured handle stays untouched
- **WHEN** the dispatcher stops a stray session
- **THEN** the captured handle is neither stopped nor retired

#### Scenario: Report of a stray session
- **WHEN** a report arrives from a stray session
- **THEN** no message or report of that session is processed as a result

### Requirement: A stray continuation is resent once before it becomes an obstacle

In the response after that stop batch has its results, the same message SHALL be resent once to the captured handle; the resend SHALL spend no step attempt and SHALL NOT be a rejected continuation. When the resend also returns an identifier other than the captured handle, that second stray session SHALL be stopped the same way, and the case SHALL become an obstacle of the current step under `sai/policies/obstacle-escalation.md`, with its existing budget.

#### Scenario: Message resent after the stop batch
- **WHEN** the stop batch of a stray session returns its results
- **THEN** the same message is resent once to the captured handle, spending no step attempt

#### Scenario: Resend lands in a second new session
- **WHEN** the resend also returns an identifier other than the captured handle
- **THEN** that second session is stopped the same way and the case becomes an obstacle of the current step

### Requirement: Creation and explicit-session continuations keep their behavior

Subagent creation — the first dispatch, the ready handshake, and a replacement — SHALL stay outside the handle check, because the identifier it returns is the new handle. A continuation that passes the session explicitly to `claude-dispatch.js continue --session` or `opencode-dispatch.js continue --session` SHALL be unchanged, because the tool already requires the session.

#### Scenario: A replacement is created
- **WHEN** a dispatcher creates a replacement subagent
- **THEN** the identifier it returns is the new handle and no handle check applies

#### Scenario: An explicit-session continuation
- **WHEN** a dispatcher continues a subagent through `claude-dispatch.js continue --session` or `opencode-dispatch.js continue --session`
- **THEN** the handle check does not apply

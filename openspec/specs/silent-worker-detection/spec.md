# silent-worker-detection Specification

## Purpose
Define hang detection for a worker a coordinator waits on: one watch per message over the worker's report directory, a 20-minute window of directory activity, a ping on native routes, a 5-minute grace, and disposal with a replacement when the worker is dead. The harness handback, not the watch, is the completion trigger.

## Requirements

### Requirement: A timeout pings a native worker and starts a grace watch

When a watch ends `timeout` (a 20-minute window with no activity in the directory), a coordinator SHALL, on a native route, send the ping `Write alive to <dir>/heartbeat, then go on with your work.` and launch `watch --grace` in the same response; on a cross route (an opencode-routed worker of a Claude Code coordinator, a Claude-routed worker of an opencode coordinator), whose running turn receives no message, it SHALL send no ping and launch `watch --grace` alone. `--grace` ends `active` on the first activity within 5 minutes, or the worker's closing message arrives first: the worker is alive and the coordinator launches a fresh 20-minute watch. The grace watch SHALL carry the same `--path` as the watch it follows, and once the expected report exists it SHALL NOT end `active` or `timeout`; it ends `delivered` instead, and the coordinator then receives the report. `--grace` ending `timeout` means the worker is dead. The ping is the one message a coordinator sends while a worker's turn may still be running, and the worker answers it by writing `alive` to `<dir>/heartbeat` and going on. A `timeout` with no message outstanding (the coordinator is doing its own work or waiting for the user) SHALL be no obstacle and SHALL launch no grace.

#### Scenario: Native route is pinged

- **WHEN** the watch of a Claude Code subagent or a native opencode worker ends `timeout`
- **THEN** the coordinator sends the ping and launches the grace watch in the same response

#### Scenario: Cross route is not pinged

- **WHEN** the watch of a cross-routed worker ends `timeout`
- **THEN** the coordinator sends no ping and launches `watch --grace` alone

#### Scenario: Grace ends active

- **WHEN** a file changes in the directory within the grace window, or the worker's closing message arrives
- **THEN** the coordinator treats the worker as alive and launches a fresh watch with the same `--path`

#### Scenario: No message outstanding is ignored

- **WHEN** a watch ends `timeout` while no message to that worker is outstanding
- **THEN** the coordinator records no attempt and launches no grace watch

### Requirement: A dead worker is an obstacle of the step

When `--grace` ends `timeout` the coordinator SHALL treat the worker as dead: dispose it (`subagent-coordinator.md` § Dispose) and replace it with a new worker in a new report directory and a coordinator-written hand-over, as an ordinary obstacle of the step under `@sai/policies/obstacle-escalation.md`, with its budget of 3 attempts and no user question of its own. The dead worker counts as one attempt. The 20 + 5 minute windows and the budget SHALL stay unchanged. Claude Code and opencode SHALL behave alike.

#### Scenario: Dead worker is replaced
- **WHEN** the grace watch of a `/sai-3-implement` RED or GREEN worker ends `timeout`
- **THEN** the coordinator records one attempt, disposes the worker, and creates a replacement with a hand-over in a new directory, without asking the user

#### Scenario: A long command keeps its worker alive
- **WHEN** a worker runs the test suite through `run-logged.js`
- **THEN** the wrapper's heartbeat keeps the directory active and the worker is not declared dead

### Requirement: Waiting messages name the worker role

Every message a coordinator prints about a wait SHALL name the role of the worker it waits on (spec, design, plan RED, fix RED, GREEN, review, security, performance, accessibility, commit, archive, backfill, merge, Direct Build implementer, or expert), so a user who sees several workers, or two workers of the same family, can tell which one is meant. `sai/policies/subagent-coordinator.md` SHALL be the only statement of this rule, and the coordinator cards SHALL NOT repeat it.

#### Scenario: Design and plan RED are told apart
- **WHEN** the design coordinator waits for the plan RED worker
- **THEN** its wait message names the plan RED role, not only the `sai-2-` agent family

#### Scenario: Parallel audits each get their own line
- **WHEN** `/sai-deep-review` waits for several audit workers at once
- **THEN** the coordinator prints one line per worker, each naming its own audit role

### Requirement: Activity line on request and on coordinator wakes during a worker wait

To show whether a waited-on worker is still working, the coordinator SHALL run the one-shot `subagent-reports.js status --dir <report-dir> --role <role> [--since <time>]` for each worker it waits on, in one batch, and SHALL print each `line` when the user asks for the status of a wait and on each of its own cache-warm wakes while it waits for a worker. The coordinator SHALL never send the worker a status request. With cache warming off, the line SHALL appear only when the user asks. A wake with no worker being waited on SHALL keep the main-session literal of `cache-warming.md`.

#### Scenario: User asks for the status of a wait
- **WHEN** the user asks whether the waited-on worker is still working
- **THEN** the coordinator runs `subagent-reports.js status` and prints its activity line without sending the worker any message

#### Scenario: Wake while waiting for a worker
- **WHEN** a coordinator cache-warm wake opens a turn while it waits for a worker
- **THEN** it prints the activity line of each waited-on worker instead of the literal

### Requirement: Coordinator profiles grant the protocol verbs

The shared `coordinator` capability profile in `sai/install-manifest.json` SHALL allow `node {sai}/tools/subagent-reports.js` `open *`, `receive *`, `status *`, `watch *`, and `close *`, and `node {sai}/tools/dispose.js *`; the worker profiles SHALL allow `subagent-reports.js put *` and `run-logged.js *`, and a profile that needs the liveness guard `subagent-reports.js live *`. No profile SHALL grant `accept` or `retire-handle`.

#### Scenario: A coordinator may watch and dispose
- **WHEN** the capability profiles are compiled for a coordinator command
- **THEN** its shell grants include `subagent-reports.js receive`, `status`, `watch`, `open`, `close`, and `dispose.js`, and none for `accept` or `retire-handle`

### Requirement: One watch per message observes the worker's directory and its expected report

With each message to a worker, a coordinator SHALL launch `subagent-reports.js watch --dir <report-dir> --path <expected report>` in the background (Claude Code `Bash` with `run_in_background: true` and the description `watch-<role>`; opencode shell with `background: true`) and SHALL stop it (Claude Code `TaskStop`, opencode shell removal) in the batch that handles the worker's handback. The watch SHALL end only on its timeout, on a disposed directory (`closed`), on `delivered` once the expected report has stayed unchanged for 60 seconds, or when its coordinator stops it. Once the expected report exists, neither the grace mode nor the window mode SHALL end the watch as `active` or `timeout`; it waits out the 60 seconds and ends `delivered`, or ends `closed` when the directory disappears. Any file created or changed in the directory, nested helper directories included (a progress report, a draft, a log, a helper's result, the `heartbeat` file), SHALL restart the 20-minute window, so a worker waiting on its own helper or on a wrapped long command counts as alive. A watch that cannot be launched (no shell, a refused permission) SHALL print one notice and the run SHALL go on without it. Claude Code and opencode SHALL behave alike. Without `--path`, the watch SHALL behave as it did before this change.

#### Scenario: Activity restarts the window

- **WHEN** a worker or its helper writes a file in the report directory during the window
- **THEN** the watch does not end at that moment and measures quiet time from that activity

#### Scenario: The handback ends the wait

- **WHEN** the worker's handback arrives
- **THEN** the coordinator stops that message's watch in the batch that handles the handback and receives the expected file

#### Scenario: A saved expected report ends the watch as delivered

- **WHEN** the expected report file has stayed unchanged for 60 seconds while the worker's turn is still running
- **THEN** the watch ends `delivered` with the report path, and the coordinator receives the file as the handback would have delivered it

#### Scenario: A watch that cannot start does not stop the run

- **WHEN** launching the watch fails because no shell is available or the permission is refused
- **THEN** the coordinator prints one notice and keeps waiting for the worker without the watch

#### Scenario: A watch without the expected report keeps the window

- **WHEN** the expected report does not exist and no handback arrives
- **THEN** the watch ends `timeout` only after the 20-minute window passes with no activity in the directory

### Requirement: A coordinator receives a report on the handback or on delivered, whichever comes first

When a worker's handback or a watch's `delivered` result arrives, the coordinator SHALL receive the expected report once, as `sai/policies/subagent-coordinator.md` § Receive says. A late handback, one that arrives after its watch already led to the report through `delivered`, SHALL be ignored: the coordinator SHALL NOT receive the report again, SHALL spend no attempt, and SHALL NOT take that notice as the answer to a later message. A `delivered` result for a report already received SHALL be ignored the same way. While that late handback is still due, when a later message is already sent, its expected report does not exist, and the notice names no report, the coordinator SHALL treat the first such notice as the late one and keep waiting under the running watch. When no report is saved, the watch SHALL NOT end early, and the ping after 20 minutes SHALL stay. Any other handback without a saved report SHALL still lead to the request to save it, as `sai/policies/subagent-coordinator.md` § Invalid reports and hung workers says.

#### Scenario: Late handback after delivered

- **WHEN** a handback arrives after the watch already received the report through `delivered`
- **THEN** the coordinator ignores it, receives nothing again, and spends no attempt

#### Scenario: Delivered for a report already received

- **WHEN** a `delivered` result arrives for a report the coordinator has already received
- **THEN** the coordinator ignores it

#### Scenario: Notice without a report while a later message waits

- **WHEN** a report was received through `delivered` and its handback has not arrived, a later message is already sent, its expected report does not exist, and a notice names no report
- **THEN** the coordinator treats the notice as the late one of the earlier turn and keeps waiting under the running watch

#### Scenario: Handback without a report and no late handback due

- **WHEN** a handback arrives, the expected report does not exist, and no late handback is due
- **THEN** the coordinator stops the watch and asks the worker to save the report of the work already done

#### Scenario: No report saved

- **WHEN** no report is saved and no notice arrives
- **THEN** the watch does not end early and the ping after 20 minutes stays

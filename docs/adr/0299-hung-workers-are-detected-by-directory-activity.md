# ADR 0299: Hung workers are detected by directory activity, a ping, and a grace window

<!-- adr-index: supersedes 0219, supersedes 0296 -->

## Status

Accepted.

## Context

ADR 0219 watched the report directory to recover undelivered reports and, later, to detect silent workers through a writable-paths file and a project activity walk; ADR 0296 kept one watch per directory for a worker's lifetime. Without message loss (ADR 0298) the watch only needs to catch a hung worker.

## Decision

The coordinator launches one background `subagent-reports.js watch --dir <worker dir>` with each message and stops it in the batch that handles the handback. The watch never delivers a report: any file created or changed under the worker's directory, nested helper directories included, restarts a 20-minute window, and the watch ends only on `timeout` or when stopped (`closed` if the directory disappears). On a timeout a native route gets the ping `Write alive to <dir>/heartbeat, then go on with your work.`; a cross route (opencode-routed, Claude-routed), whose running turn no message reaches, gets none. Either way a 5-minute `watch --grace` follows: activity or the closing message means alive and a fresh watch starts; nothing means dead, and the worker is disposed and replaced under the existing ladder. A worker runs long commands through `run-logged.js`, which logs into its directory and touches `heartbeat` at start and every 10 minutes; a worker's helpers live in subdirectories (`open --parent`). `--settle`, `--silent-after`, the writable-paths input, the activity walk, and the `reports` output are removed.

## Alternatives Considered

- Watch only the expected file: a long test suite or a helper wait would look silent.
- Model-written timed heartbeats: cost a turn and a tool call each; the wrapper process writes them for free.

## Consequences

A worker silent for 25 minutes on every route is declared dead; a worker busy beyond 20 minutes in one turn without writing anything is pinged (risk accepted by the user). Plan's research directory lives outside the spec worker's directory so design can read it after the spec worker is disposed, so explorer writes there do not count as the spec worker's activity.

## Provenance

Change `agent-subagent-protocol-redesign`, decisions "P.10 — The coordinator names the report path; one watch on it with a 20-minute timeout, a ping, and a 5-minute grace", "P.12 — The watch is a timeout only; the harness notification is the completion trigger", "P.21 — A ping is answered by any new file in the worker's directory within 5 minutes, or by its closing message", "P.23 — Cross-routed workers get no ping; the 5-minute grace still runs", and "P.24 — Deterministic heartbeat: a long-command wrapper and nested helper directories".

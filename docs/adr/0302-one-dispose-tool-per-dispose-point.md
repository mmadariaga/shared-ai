# ADR 0302: One dispose tool call per dispose point, closing warming chains by session

<!-- adr-index: amends 0210, amends 0213, amends 0215, amends 0220 -->

## Status

Accepted.

## Context

Disposing a worker took several calls per worker: the native stop, `dispose-shells.js` on opencode, `claude-dispatch.js stop` for Claude-routed workers, `retire-handle`, and on opencode a `dispose` message decided by the worker's last `warming:` line (ADRs 0213, 0215, 0220). `dispose-shells.js` closed only the warming chains of the `wait.js warm` shells it found running, leaving a gap between a wait's exit and its re-arm.

## Decision

`sai/tools/dispose.js` (absorbing `dispose-shells.js`) takes every worker of one dispose point as `--worker <route>,<session>[,<report-dir>]` and, per worker, renames its report directory (ADR 0301), runs the route's non-native stop (opencode native: remove the session's shells and its descendants'; `claude-routed`: `claude-dispatch.js stop`; `opencode-routed`: stop the running turn by session through `opencode-dispatch.js`'s turn lock, so a resumed run can stop it from the recorded handle), and closes every warming chain whose `agent_session` is the worker's session, whether or not a wait runs. The coordinator issues it in one response with the native stops (Claude Code `TaskStop` on the agent ID or on an opencode-routed turn's `Bash` task) and the stop of every watch of the point. Statuses, the cascade, and the output live in the tool's `--help`. The `dispose` message is gone.

## Alternatives Considered

- Keep per-route calls in prose: about 7k of lifecycle rules for what one tool call does.

## Consequences

Prose keeps the four dispose points, the native stops, the one-batch rule, and the one-notice failure rule. The installer retires the old `dispose-shells.js` copy on both harnesses.

## Provenance

Change `agent-subagent-protocol-redesign`, decision "P.18 — One `dispose` tool call per dispose point" and its refinement under "P.23 — Cross-routed workers get no ping; the 5-minute grace still runs".

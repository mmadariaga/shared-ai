# ADR 0306: Cross-route messages live in the worker's directory, and both `start` tools publish their handle

<!-- adr-index: amends 0294; amends 0221; amends 0240 -->

## Status

Accepted.

## Context

A coordinator that dispatched across harnesses opened a separate message directory once per run, kept it with the handles, and closed it at run close, beside the per-worker report directory it already had. On the Claude-routed route it also ran `claude-dispatch.js session` once per worker to learn a UUID before `start`, so the handle was held from launch (ADR 0294), while `opencode-dispatch.js start` already published its `sessionID` to `<input-file>.session`.

## Decision

Each message to a cross-routed worker, the creation and every continuation, is a file inside that worker's own report directory under the reserved name `message-<n>.txt` (`<n>` as in the report file it names), so `dispose.js` renames it with the directory and no separate directory exists. `claude-dispatch.js start` chooses the session UUID itself and writes it, with a final newline, to `<input-file>.session` before it launches `claude -p`; a sidecar that cannot be written fails the turn with `exit_code: null` and nothing sent. The coordinator reads the handle from the sidecar on both cross routes, and the two dispatch policies' § Create are symmetric. The `session` subcommand and `start --session` are retired: no caller other than the coordinator flow used them.

## Alternatives Considered

- Keep the message directory: a second directory per run with no function of its own.
- Keep `session` beside the sidecar: two ways to learn the same handle.

## Consequences

One `open` and one `close` fewer per run per cross route, and one `session` call fewer per Claude-routed creation. The handle stays held from launch on every route and is never parsed from worker text.

## Provenance

Change `agent-subagent-protocol-prompt-standard`, decision "P.32 — Cross routes keep their message files in the worker's report directory, and `claude-dispatch.js start` publishes its own handle".

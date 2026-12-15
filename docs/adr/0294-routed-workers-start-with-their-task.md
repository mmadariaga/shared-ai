# ADR 0294: Routed workers start with their task

<!-- adr-index: amends 0188; amends 0268; refs 0221; refs 0240 -->

## Status

Accepted.

## Context

ADR 0188 opened every routed worker with a ready handshake for two reasons: a resumable handle before any expensive work, and a no-commit guard snapshot taken between the handle capture and the task. ADR 0268 already dropped the handshake for explorers because both harnesses return the handle at launch (`Agent(run_in_background: true)` returns the `agentId`, `subagent(..., background: true)` returns the `sessionID`), and it kept the handshake for routed workers. The handshake cost one extra worker turn and one extra coordinator round trip per worker, a ready-only prompt rendered by the installer, a "returns no ready" obstacle, a failed-ready-turn fallback in both cross-harness dispatch policies, and an `event: ready` case in the protocol literals and in continuation rejection. No tool, validator, or `sai-state` machine consumed the ready event. The one route without a handle at launch was a Claude Code coordinator's opencode-routed worker: `opencode-dispatch.js start` parsed the `sessionID` only after the turn ended.

## Decision

Every routed worker, on every route, is created with its first task in the creation message: the `--report-dir` line, the `--harness` line of a cross-routed worker, any extra envelope line the caller sends (backfill's `--transfer-dir`, Direct Build's `--direct-build`, `--document-file`, `--document-hash`, `Scratch folder:`), then the step pointer or the brief. The installer renders no ready-only prompt: the worker matrix rejects a `dispatchPrompt` field, and both binding templates create the worker with `prompt: "<first message>"`; the worker's own agent file already fetches its contract.

The handle is captured from the tool or the harness at launch, never from worker text: the Claude Code `agentId`, the opencode `sessionID`, the UUID chosen before `claude-dispatch.js start`, and for an opencode-routed agent the `sessionID` that `opencode-dispatch.js start` now writes to `<input-file>.session` beside the message file as soon as the first streamed event names it. The final JSON object of `start` is unchanged.

The no-commit guard snapshot is taken before the worker is created, so no worker runs before its window opens: `/sai-commit` and `/sai-backfill` take their snapshot before creating the worker, and Direct Build creates its implementer at Step 1, after the snapshot, `slice_snapshot`, and `baseline-dirty.txt`. Implement records `record ref=worker` right after creation. A first turn of a cross-routed worker that never reached the other CLI (`exit_code: null`) falls back once to the native call; any other failed first turn is an ordinary failed turn of the step.

Each binding template also carries the generic coordinator cycle once (create with the first task, `receive` before reading any field, keep the watch, recover invalid and undelivered reports, dispose), and the coordinator cards keep only their own data. The binding loads the receiver policy with a conditional fetch before its first creation, where it was already required, so no coordinator's start load grows.

## Alternatives Considered

- Keep the handshake for routed workers only (ADR 0268's line): keeps one turn and one round trip per worker for a handle both harnesses already return at launch.
- Keep the handshake only on the Claude Code → opencode route: leaves a special case in prose; publishing the `sessionID` from the tool closes the gap with no worker turn.

## Consequences

One worker turn and one coordinator round trip fewer per routed worker, with no new worker prose. A hung first turn on the opencode-routed route stays stoppable through its `Bash` task and is now retirable through the early `sessionID`. Coordinators that created a worker before their guard snapshot now open the window first. `event: ready` is no longer a protocol literal. The specs `two-phase-worker-handshake`, `worker-fast-handshake`, and `explore-two-phase-startup` are retired.

## Provenance

Change `agent-subagent-protocol`, decisions P.1 and P.4.

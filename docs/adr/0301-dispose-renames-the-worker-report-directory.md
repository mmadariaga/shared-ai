# ADR 0301: Dispose renames the worker's report directory; only native opencode workers check liveness

<!-- adr-index: amends 0297, refs 0213 -->

## Status

Accepted.

## Context

Archived change `2026-11-17-contain-retired-workers` stopped a revived opencode worker (opencode cannot abort a child session's in-flight turn, ADR 0213) through a `.sai-retired` handle record that `put` checked against the caller's session, fed by a `--harness` envelope line. ADR 0297 disposed recorded handles at Implement resume with `retire-handle`.

## Decision

At every dispose point the worker's report directory is renamed to `<dir>.retired`; from then on `put` and `live` answer `gone` before any other check, and the run's `close` removes the renamed copy. `retire-handle`, `.sai-retired`, the session-based refusal, and the `--harness` envelope line of cross-routed workers are removed (`put` and `live` drop `--harness`; `open --harness` stays). Only a worker running natively in opencode runs `live` before its first file write after a shell command, and on `gone` writes nothing and ends with the stop literal; Claude Code and cross-routed workers skip it because their stop kills the process. Implement resume (ADR 0297) disposes the recorded handle with the `dispose` tool and the directory recorded in `run.report_dirs` (one directory per worker).

## Alternatives Considered

- Remove the directory: nothing rereads a report after receipt, but renaming keeps the reports inside the run at the same cost.

## Consequences

Containment of revived opencode turns rests on the rename and the opencode-only `live` check. A helper directory is not renamed at the helper's dispose; it closes with its owner.

## Provenance

Change `agent-subagent-protocol-redesign`, decisions "P.16 — Dispose removes the worker's directory; the liveness check runs only in native opencode workers" and "P.22 — The `--harness` envelope line of cross-routed workers goes".

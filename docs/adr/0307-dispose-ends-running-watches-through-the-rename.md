# ADR 0307: The dispose batch stops no watch; the directory rename ends it

<!-- adr-index: amends 0302; refs 0299; refs 0301 -->

## Status

Accepted.

## Context

ADR 0302 put the stop of every watch of a dispose point in the same response as the `dispose.js` call and the native stops. A watch ends by itself with `ended: closed` when its directory disappears (`subagent-reports.js watch --help`), and `dispose.js` renames the worker's directory to `<dir>.retired` (ADR 0301). On opencode the watch is a shell of the coordinator's session, which `dispose.js` never removes, so the stop depended on the model remembering it.

## Decision

The dispose batch holds the `dispose.js` call and the native stops only. A watch still running at a dispose point ends with `ended: closed` once the rename lands, within one poll, and the existing `closed` branch of `subagent-coordinator.md` § Watch handles it: nothing follows. The stop of a message's watch in the batch that handles its closing line (ADR 0299) is unchanged. A test pins that a watch on a directory that `dispose.js` renames ends `closed`.

## Alternatives Considered

- Keep the explicit stop: one more call per watch at abandon, stop, and an abrupt close, on a path the tool already ends.

## Consequences

Abandon, stop, and close points issue fewer calls, and a forgotten watch stop can no longer leave a watch running past its worker.

## Provenance

Change `agent-subagent-protocol-prompt-standard`, decision "P.31 — The dispose batch stops no watch; the directory rename ends it".

# ADR 0300: Continuations wait for the end of the subagent's turn

<!-- adr-index: refs 0294, refs 0221, refs 0240 -->

## Status

Accepted.

## Context

Archived change `2026-11-23-claude-optimistic-continuation` let a Claude Code coordinator send a continuation as soon as a handback arrived, with rejection, repeat, and resend rules, because waiting for `completed` after the short ready turn stalled unattended runs. ADR 0294 removed the ready turn. opencode and both cross routes already continued only after the turn ended. The continuation handle check (archived `2026-11-30-continuation-handle-check`) guards against a coordinator-model error, not message loss.

## Decision

On every harness a dispatcher sends the next message to a worker, helper, or explorer only after that subagent's turn has ended (Claude Code: its `completed` task notification; opencode and cross routes: as their binding or dispatch policy says). The optimistic send and its rejection rules are retired. The ping of ADR 0299 is the one message sent while a turn may still run, and a stop call never waits. Each binding's § Continue states the handle check once beside its continuation call: when the result names another session, stop it and resend once; a second time is an obstacle of the step. The stray session's `retire-handle` record and warming bookkeeping are gone.

## Alternatives Considered

- Keep the optimistic send: its rules existed for the ready turn that no longer exists.

## Consequences

One continuation rule for every harness, stated in `subagent-coordinator.md` § Continue and the two bindings. The delay between a Claude Code handback and its `completed` notification on 2.1.347 is not measured.

## Provenance

Change `agent-subagent-protocol-redesign`, decisions "P.14 — Continue a worker only after its turn has ended, on every harness" and "P.15 — The handle check becomes one sentence in each binding".

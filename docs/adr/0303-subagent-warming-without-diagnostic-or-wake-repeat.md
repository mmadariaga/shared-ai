# ADR 0303: Subagent warming without the diagnostic line, the wake repeat, or the dispose message

<!-- adr-index: amends 0202, amends 0212 -->

## Status

Accepted.

## Context

Subagent cache warming (ADRs 0202, 0212) stays for Build's kept GREEN worker continued by the expert stage after a long pause. Several of its parts existed only for message loss or for the opencode dispose: the `warming: true|false` line on every subagent message, a worker repeating its last result on a wake, the duplicate counter of the main session, and the `dispose` message.

## Decision

Warming stays with its switch, `begin`, arm check, and window. The `warming:` diagnostic, the wake repeat of the last result, the duplicate signal (`wait.js duplicate`), and the opencode `dispose` message are removed. The `dispose` tool closes every chain of the disposed agent's session (ADR 0302). The coordinator keeps one rule: a wake literal is not a result and does not end a message's work. The stop literal stays for an agent whose `put` or `live` answered `gone`, and for a wake that is not `wait.js` JSON. Main-session warming is unchanged.

## Alternatives Considered

- Remove subagent warming: rejected by the user; the Build lifetime decisions rely on it.

## Consequences

`docs/project-settings.md` § Cache warming no longer describes the diagnostic line or the wake repeat.

## Provenance

Change `agent-subagent-protocol-redesign`, decision "P.17 — Subagent warming stays, slimmed".

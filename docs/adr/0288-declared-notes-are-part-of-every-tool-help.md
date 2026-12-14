# ADR 0288: Declared notes are part of every tool help

<!-- adr-index: refs 0273 -->

## Status

Accepted. Refs 0273, which puts a tool's contract in its help.

## Context

`sai/tools/usage.js` renders a declared entry's `notes` in the text help and passes them to a JSON tool's help callback, but eleven JSON tools (`issue-import`, `backfill-no-specs`, `dispose-shells`, `from-backlog`, `new-change-branch`, `from-next-backlog-item`, `project-settings`, `transfer`, `plan-proof`, `merge`, `retrospective`) built their `--help` object from `usage`, `examples`, and `content` only. Their notes, such as the result fields of `issue-import.js plan`, were declared and never shown, so a card had to restate what the help was meant to carry.

## Decision

A note declared in a usage declaration is part of the help at its level: the general block or the selected subcommand. A text help prints it; a JSON help lists it in `notes`, after `usage`, when the level declares any. A usage error keeps its existing shape. `test/tool-usage.test.js` runs `--help` at every level of every agent-facing tool that declares notes and fails when one is missing. `issue-import.js plan` names its composed result fields in its note.

## Alternatives Considered

- **Fix only `issue-import.js`.** Rejected: the same callback dropped notes in ten more tools, and nothing would stop a new tool from doing it.
- **Restate the result fields in the card.** Rejected: the tool owns its result, and a copy drifts.

## Consequences

- JSON help objects gain a `notes` key where notes are declared; results, exit codes, and flags are unchanged.
- A new JSON tool that drops its notes fails the suite.

## Provenance

Change `plan-invocation-input-review`, decision R1.5 of the `/sai-plan` section 1 review.

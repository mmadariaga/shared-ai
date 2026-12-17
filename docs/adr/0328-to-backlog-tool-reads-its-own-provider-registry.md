# ADR 0328: `to-backlog.js` reads the provider registry of its own installation

<!-- adr-index: refs 0273 -->

## Status

Accepted. Refs ADR 0273.

## Context

Every `to-backlog.js` operation took the provider registry as a required positional. The skill, `/sai-explore`, `/sai-plan`'s issue import, and the implementation-start policy each spelled out where the registry lives ("the installed `to-backlog/providers/registry.json`", "this skill's directory", "the harness root that holds this skill's `skills/` directory"), and the same-installation rule between tool and registry lived only in that prose.

## Decision

The `<registry.json>` positional is optional on all 23 operations. Without it, the tool reads `skills/to-backlog/providers/registry.json` beside an installed `sai/tools/`, or `skills/universal/to-backlog/providers/registry.json` in a source checkout, the reverse of the lookup `scripts/prepare-temp.js` already does, and fails before any remote call when neither exists. An explicit positional produces the same output as before. The prompts drop every sentence that located the registry; `--help` states the default.

## Alternatives Considered

- Keep the positional required and the prose: four callers kept restating a lookup the tool can do, and the same-installation rule stayed unenforced.

## Consequences

Tool and registry always come from one installation, now in code. Callers name only the verb and its input file.

## Provenance

Change `to-backlog-prompt-standard`, decision "TB.7 — `to-backlog.js` finds its own provider registry".

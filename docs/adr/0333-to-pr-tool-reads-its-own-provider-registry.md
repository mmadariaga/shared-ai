# ADR 0333: `to-pr.js` reads the provider registry of its own installation

<!-- adr-index: refs 0328 -->

## Status

Accepted. Refs ADR 0328.

## Context

Every `to-pr.js` operation took the provider registry as a required positional, while `target` and `authorization-target` already read the registry of their own installation. The skill spent four clauses locating the registry ("this skill's directory", "the harness root that holds this skill's `skills/` directory", "quote paths separately") and `/sai-build`'s publication card restated that tool and registry come from one installation.

## Decision

The `<registry.json>` positional is optional on the eleven operation verbs. Without it, the tool reads `skills/to-pr/providers/registry.json` beside an installed `sai/tools/`, or `skills/universal/to-pr/providers/registry.json` in a source checkout (`bundledRegistryPath`), the lookup `target` and `authorization-target` already used, and fails with a reinstall hint when neither exists. An explicit positional produces the same output as before. `--help` shows `[<registry.json>]`, a registry note, and examples without the positional; the prompts drop every sentence that located the registry. This mirrors ADR 0328 for `to-backlog.js`.

## Alternatives Considered

- Keep the positional required and the prose: the skill and a caller card kept restating a lookup the tool already performs for two of its verbs.

## Consequences

Tool and registry always come from one installation, in code. The skill names only the verb and its input file.

## Provenance

Change `to-pr-prompt-standard`, decision "TP.6 — `to-pr.js` finds its own provider registry".

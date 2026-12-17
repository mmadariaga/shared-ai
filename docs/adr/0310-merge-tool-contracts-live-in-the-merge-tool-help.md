# ADR 0310: The merge tool contracts live in the merge tool help

<!-- adr-index: refs 0273; refs 0288 -->

## Status

Accepted.

## Context

`/sai-merge` kept a 15.5k satellite card, `sai/commands/merge/mechanics.md`, that the coordinator loaded on every run, a clean one included. It restated what each `merge.js` call returns (receipt fields, exit codes, the simulation summary, the containment indicators and their bounded summary, the conflict signature, the duplicates result, the complete resolution payload, the record-and-summary convention), resolved `merge.js` a second time, and held the recipe format the worker needed in a file the worker never loads. The worker's `steps/common.md` and both correction steps restated the bundle fields, the provenance fields, and the byte-range contract the same way. ADR 0273 puts a machine contract in the tool's help, and ADR 0288 makes the declared notes part of every help.

## Decision

The contracts of `merge.js` live in its `--help`: the general notes hold the receipt shape, the outcomes, the exit codes, and the record convention, and each subcommand's notes hold its output (`preflight`, `provenance`, `simulate`, `conflicts`, `shortcut`, `correction`, `bundle`, `write`, `resolution`, `verify`, `collision`, `renumber`, `duplicates`, `status`). `mechanics.md` is retired with a `managedHashes` entry. The decisions and guardrails it held move into the coordinator step that uses them (records written exclusively and hash-checked, indicators that never decide, provenance immutable after the launch), and the recipe format moves into `steps/resolve.md` § Saving a recipe. The worker steps keep their decision rules and point at `bundle --help` and `correction --help` for the field and range formats. `test-select.js command --help` names the fields of its answer, so the merge card's Start step needs no policy to read it.

## Alternatives Considered

- Slim `mechanics.md` and load it with `Fetch?` at the first stop: the contracts would still drift from the tool, and a resolved stop would still pay for them.
- Fix only the `steps/resolve.md` pointer: leaves the always-loaded restatement in place.

## Consequences

The coordinator's always-loaded tree drops `mechanics.md`, and a tool change updates one place, pinned by the help-drift tests of `test/tool-usage.test.js` and the merge suites. An agent reads a call's output from the call's own `--help` when it needs the detail.

## Provenance

Change `merge-prompt-standard`, decision "M.8 — Dissolve `mechanics.md`: contracts to `merge.js --help`, recipe format to the worker, decisions to the card", decision "M.29 — `steps/common.md` keeps decision rules; bundle and provenance field lists go to `--help`", and decision "M.32 — The correction steps share the `corrections` contract through `correction --help`".

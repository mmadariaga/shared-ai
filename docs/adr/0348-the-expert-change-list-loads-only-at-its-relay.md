# ADR 0348: The expert-change list loads only at its relay

<!-- adr-index: refs 0244, refs 0293 -->

## Status

Accepted. Refs ADR 0244, which limits the expert's changes, the ones the build worker judges, to production files, and ADR 0293, which records the closed expert stage.

## Context

`sai/commands/implement/green-worker.md` § Expert-change list (0.7k) told the build worker how to answer the expert's changes. GREEN read it at every creation, in every `/sai-build` and `/sai-deep-review` run with production work, including runs whose expert answer is `no`; only the relay of `build/expert-checkpoint.md` § Expert stage uses it. It opened "Inside `/sai-build`", stale since `/sai-deep-review` keeps the build worker too, and its one verdict line per entry contradicted the three-sentence limit of `summary` in `implement/worker-common.md` whenever the list held more than three entries.

## Decision

The rule lives in its own file, `sai/commands/implement/expert-change-list.md`, with its objective and completion criterion: every entry has its `<identifier>: accept|reject — <reason>` line in `summary`, however many entries the list holds, beyond the three-sentence limit; no file changes, `changed_files: []`, `test_command: ""`, and `notes` names any change it could not judge. The GREEN card loads it with `Fetch?` when a message carries an expert-change list instead of a step, so a kept worker loads it at the first relay and a worker created for the relay loads it with its creation message. `build/expert-checkpoint.md` § Expert stage step 4 points to the new file. Direct Build's own relay is a different worker and keeps its own section.

## Alternatives Considered

- Keep the section in the card: every GREEN creation pays for a branch most runs never reach.
- A closed report field for the verdicts: the expert reads them as message text, and no tool parses them (GW.12).

## Consequences

GREEN's creation no longer loads the 0.7k section; a relay loads the 0.9k file once. The relay, the verdict format, attribution, feedback rounds, and the decision of `build/expert-checkpoint.md` are unchanged, for `/sai-build` and `/sai-deep-review` alike.

## Provenance

Change `green-worker-prompt-standard`, decision "GW.10 — The expert-change list loads only at its relay (`Fetch?` at the branch)".

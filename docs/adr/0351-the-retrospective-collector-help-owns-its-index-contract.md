# ADR 0351: The retrospective collector's help owns its argument, term, and index contract

<!-- adr-index: refs 0273, refs 0288 -->

## Status

Accepted. Refs ADR 0273, which puts a machine's contract in the tool's help, and ADR 0288, which makes declared notes part of every tool help.

## Context

The `/sai-retrospective` card (`sai/commands/retrospective/body.md`) restated what `sai/tools/retrospective.js` implements: the § Terms block (execution, child session, principal worker, auxiliary agent), the meaning and defaults of `--paths`, `--with-worktrees`, and `--limit`, the fields of the index result and its error shape, and the opencode addressing of `excerpt`. The analyst applies none of these: the collector classifies executions and agents, applies the defaults and reports them in `defaults_applied`, and validates the `excerpt` forms. `index --help` carried one note and `excerpt --help` one, so the contract had only this prose copy, always loaded and free to drift.

## Decision

`retrospective.js` declares the contract in its help notes. `index --help` defines the four terms as the index uses them; gives the meaning and defaults of `--paths`, `--with-worktrees`, and `--limit`; lists the top-level keys, the execution and agent fields, the harness and project status values, the `unavailable` and `wakes: null` meanings, and the exit 2 shape with every error code the module throws. `excerpt --help` gives the opencode `ses_` addressing of `--session` and `--agent` and the record shape. A test in `test/retrospective-tool.test.js` asserts that every top-level key of an index result and every `ToolError` code of the module appear in the `index --help` notes, and that the `excerpt --help` note names the `ses_` forms.

The card keeps only what the analyst decides and the guardrails: the argument syntax and the pass-through rule, the target question on `MISSING_TARGET` or `UNRECOGNIZED_TARGET`, "a figure the collector could not read is `unavailable` (`wakes: null` for wakes): report it as missing, never as zero", the pre-analysis statements, the reading order, the three analysis tracks, and the report. The tool's output, exit codes, and `cost` mode are unchanged.

## Alternatives Considered

- Keep the prose copy in the card: about 3k characters always loaded for no analyst action, with no test against drift.
- Move the terms to `GLOSSARY.md`: the glossary holds pipeline domain terms, and these are the collector's classification.
- Move the missing-figure guardrail to the help as well: it is a user-boundary guardrail, so it stays in the prompt the analyst always loads.

## Consequences

The card drops from 8.1k to 5.0k characters and the start load from 33.6k to 30.5k on Claude Code (33.7k to 30.6k on opencode). `index --help` grows from 0.5k to 2.4k and `excerpt --help` from 0.4k to 0.7k, read only when the analyst needs a field's meaning or a call's form. The no-target branch now asks after the collector's `MISSING_TARGET` answer (one 0.4k call); the user sees the same question.

## Provenance

Change `retrospective-prompt-standard`, decisions "RT.3 — § Terms leaves the card; the collector's four terms move to `index --help`", "RT.4 — Step 1 keeps the syntax and the pass-through rule; the argument meanings live in the collector help", "RT.6 — The index output contract moves to `index --help`; the card keeps what the analyst decides", and "RT.7 — The opencode addressing of `excerpt` moves to `excerpt --help`".

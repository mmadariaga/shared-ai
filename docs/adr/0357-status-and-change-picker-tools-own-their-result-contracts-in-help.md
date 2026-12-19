# ADR 0357: `status.js` and `change-picker.js` own their result contracts in `--help`

<!-- adr-index: refs 0273, refs 0288, refs 0355 -->

## Status

Accepted. Refs ADR 0273, which puts a machine's contract in the tool's help, ADR 0288, which makes declared notes part of every tool help, and ADR 0355, the latest application of both to skill tools.

## Context

The status card and `change-picker.md` branch on result fields that the tools' help did not name: `outcome`, `resolved_name`, `candidate`, `option_count`, the `see-all` value, and the refusal `reason`. `status.js --help` declared `1 = refused`, but the tool never throws its `Refusal` and its renderers always return `ok: true`, so it exits only 0 or 2; an unknown change surfaces as `openspec status failed: …` on stderr with exit 2. The card carried an exit-1 branch that no run could take.

## Decision

- `change-picker.js resolve --help` names its JSON result: every top-level field, the shape of each outcome (`supplied`, `confirm`, `select`, with the `See all` option first under `--bulk-option`), `options[]` as `{ label, value }`, and the exit-1 refusal payload (`reason: no-active-changes`, `outcome: none`). The bulk value comes from `BULK_VALUE`.
- `status.js --help` states the exit codes it can return (0 and 2, no 1); `panel --help` names the active and archived payload fields; `bulk --help` names the payload and row fields and the empty-table text. The unreachable exit-1 code path stays: removing it changes nothing observable.
- Help-drift tests collect every field the tools return on fixtures (a stub `openspec` and injected list and gather functions) and fail when the help misses one, or when `status.js` help names an exit code `1`.
- Non-help stdout, exit codes, and exports of both tools are unchanged.

## Alternatives Considered

- Keep the field names only in the two prose callers: two copies and no drift test.
- Make `status.js panel` refuse an unknown change with exit 1: a user-visible change of the error report, left open.

## Consequences

Agents and maintainers read the result contracts with `--help`; the tests keep the help and the code in step. The status card keeps only the field names it branches on and one exit-2 line.

## Provenance

Change `sai-status-prompt-standard`, decisions "ST.3 — The card drops the dead `status.js` exit-1 branch; `status.js` help states the real exit codes and the payload it prints" and "ST.4 — `change-picker.js resolve --help` owns its result contract".

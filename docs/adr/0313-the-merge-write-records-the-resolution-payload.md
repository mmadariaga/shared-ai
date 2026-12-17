# ADR 0313: The merge write records the resolution payload

<!-- adr-index: refs 0201 -->

## Status

Accepted.

## Context

The merge worker composed every region twice: once for `merge.js write`, and again as a JSON object inside its report's `summary`, under a `## Complete resolution payload` heading that `merge.js resolution` parsed back out of an escaped string. The coordinator then copied the report's `decisions` into `stop-{n}-confirmed.json` for every check, and copied a correction report's `corrections` into a file for `merge.js correction`. The stop shortcut needed a synthetic report and an empty confirmed list written by the coordinator, and a `git checkout --ours` per file.

## Decision

- `merge.js write --resolution <file>` takes the resolution form `{regions, whole_side, decisions}`, writes the regions as before, and records the complete resolution payload (every file of the snapshot's writes, regions as sent, whole-side files, per-file decisions) exclusively in that file, printing its path and sha256. A recorded resolution leaves no region pending; a correction snapshot takes no `--resolution`.
- The `merge` role of `worker-report-validator.js` gains `resolution: {path, sha256}`, only on `completed`. `merge.js resolution --source <report>` reads the payload from that record after checking its hash, and `--confirmed` is optional, defaulting to the report's `decisions`.
- `merge.js correction --source <report>` reads the `corrections` field of an accepted correction report.
- `merge.js shortcut` takes one `{path, route, reason}` per file of the stop, checks out `--ours` in the working tree for each shortcut file, checks it in the materialized phase as a `git-ours` resolution, gives a rejected file its captured bytes back for the worker, and writes `stop-{n}-shortcuts.md`. It never touches the index: the coordinator keeps the judgment, the `record` emit, the staging, and the recapture.

## Alternatives Considered

- Keep the embedded payload, printed ready to copy: the regions are still composed twice and parsed from prose.
- Pass the user's escalation answer as a stricter `--confirmed`: a new guardrail nobody asked for.
- Let `shortcut` also stage and recapture: it would give `merge.js` authority over the index.

## Consequences

The worker composes a stop once; the coordinator writes no copy of a report field; every resolution is still checked against the snapshot in the authored and materialized phases, and the coordinator still owns every index mutation.

## Provenance

Change `merge-prompt-standard`, decision "M.31 — `merge.js write` produces the complete resolution payload as a record", decision "M.11 — `merge.js resolution --confirmed` becomes optional and defaults to the report's `decisions`", decision "M.17 — `merge.js correction` reads the proposed ranges from the worker's report", and decision "M.10 — `merge.js shortcut` applies and checks the shortcut files and writes `stop-{n}-shortcuts.md`".

# ADR 0295: Workers validate their report at save time

<!-- adr-index: amends 0214; refs 0234; refs 0264 -->

## Status

Accepted.

## Context

ADR 0214 validates a worker report only on the coordinator side, now in `receive` (ADR 0234). A report that breaks the closed schema costs a coordinator turn, a message back to the worker, and a worker turn, and it spends one obstacle attempt; ADR 0214 notes that a first invalid report is usually a one-off slip the validator's errors correct. `put` already refused a retired caller, but as a plain check failure, and the worker liveness guard ran a separate `live` call before every report save. The expert callers diverged: a format slip in an expert report dropped the whole pass in Plan, closed and reverted the Build stage, and stopped Deep Review.

## Decision

`subagent-reports.js put` accepts `--command <name>`. Liveness is checked first: a missing report directory answers `state: gone` and a retired caller `state: retired`, exit 1, nothing written. Then a target named `progress-*` is validated as a progress report, and with `--command` any other target is validated as that command's terminal report, with the same `worker-report-validator.js` module `receive` uses. An invalid draft answers `outcome: report-invalid` with the validator's errors, exit 1, and writes nothing, so the worker corrects it and saves again under the same name in the same turn. Without `--command`, a target not named `progress-*` is written as before, which keeps the budget agents unchanged.

Every routed worker passes `--command` on `put`. The worker liveness guard keeps its `live` check before the first file write after a shell command and no longer runs it before a save: on `retired` or `gone` from `put`, the worker writes nothing more and ends with the stop literal. The coordinator still validates every report in `receive`; it never trusts a report because `put` accepted it.

An invalid expert report that still reaches the coordinator goes back once to the same expert with the validator's errors, asking only for the report of the work already done. A second consecutive invalid report, or a missing or failed report, takes the caller's own outcome: one closing-report line in Plan, a failed pass with its revert in Build, a stop without the final commit in Deep Review, retry or decline in Explore.

## Alternatives Considered

- Keep validation only in `receive`: every format slip keeps costing a round trip and an obstacle attempt.
- A second validator copy inside the report tool: two sources of the schema drift; `put` loads the same module instead.

## Consequences

A format slip is corrected inside the worker's own turn. The pre-save `live` call disappears from every worker. A retired worker never receives validation errors to fix.

## Provenance

Change `agent-subagent-protocol`, decisions P.5 and P.7.

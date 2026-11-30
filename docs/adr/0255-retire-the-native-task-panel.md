# ADR 0255: Retire the native task panel

<!-- adr-index: supersedes 0145, 0137b, 0169b; reverses ddr:0112, ddr:0113 -->

## Status

Accepted. Supersedes ADR 0145 (routed coordinators receive panel tools with non-blocking runtime degradation), ADR 0137b (non-worker idea-list glue at the harness adapter seam), and ADR 0169b (idea-list treats the Diagnosis Round as recovery). Reverses DDR 0112 (neutral task-list policy) and DDR 0113 (coordinator-only task-list emission): `supersedes` never crosses families (DDR 0107), so the domain records are reversed. The earlier records are not edited.

## Context

shared-ai carried a native task-panel contract — harness adapters, a `panel` capability grant, an Explore stage TODO and idea list, routed progress plans, and a one-time degradation notice. Current harnesses no longer expose the task tools that contract targets, so every panel surface ended in the degradation notice while the repository kept its projections, permission grants, step rules, and tests.

## Decision

Remove all task-panel support. Delete the four adapters, `sai/policies/todo-structure.md`, and `sai/commands/explore/steps/idea-list.md`; remove the `panel` capability from the manifest and `bin/capabilities.js`; keep Explore route state conversation-only; retire every removed installed file through manifest retirement records; add no substitute; keep `sai/tools/status.js panel` as a read-only text report.

## Alternatives Considered

- **Keep the panel surfaces for a future harness.** Rejected: no current harness supports them, and re-adding later costs less than carrying dead contracts.
- **Remove only the Explore surfaces.** Rejected: the capability and adapter projections would stay with no renderer.
- **Add a text fallback.** Rejected: no substitute was requested, and the `sai-state` store already holds the stage.

## Consequences

- Installs lose the adapter projections and the panel grants.
- No visible progress list remains in Explore or routed runs.
- `sai/tools/status.js panel` remains a read-only text report.
- An existing installation removes the retired files on upgrade.
- Tests, glossary, docs, and the affected specs are updated.

## Provenance

Change `remove-task-panel-support`, decision "Remove the panel in every command, not only Explore".

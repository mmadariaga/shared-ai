# harness-panel-render-binding Specification

## Purpose
TBD: Define the purpose of the harness panel-render binding capability.

## Requirements

### Requirement: Each supported harness exposes a surface-neutral panel-render binding

No supported harness SHALL expose a panel-render binding. The native task panel is retired from the SAI contracts, so no routed progress plan and no `sai-explore` stage TODO or idea list SHALL consume harness panel mechanics.

#### Scenario: Claude Code panel mechanics are reusable by a consuming surface
- **WHEN** a Claude Code surface is inspected for panel-backed list rendering
- **THEN** it finds no `sai/adapters/claude/panel-render.md` binding and no task `description` marker carrier

#### Scenario: opencode panel mechanics are reusable by a consuming surface
- **WHEN** an opencode surface is inspected for panel-backed list rendering
- **THEN** it finds no `sai/adapters/opencode/panel-render.md` binding and no `todowrite` full-array replacement

#### Scenario: A consuming surface clears only its own panel entries
- **WHEN** a surface starts
- **THEN** it performs no panel read or selective clear, because no panel entries exist

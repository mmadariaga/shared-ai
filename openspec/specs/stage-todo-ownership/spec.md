# stage-todo-ownership Specification

## Purpose
TBD - created by archiving change restore-explore-stage-todo-rule. Update Purpose after archive.

## Requirements

### Requirement: Phase A Stage TODO Paint Rule

The explore pre-crystallization stage SHALL be tracked by the `explore-idea@1` machine and reported in the conversation. It SHALL render no stage TODO and no native task-panel entry.

#### Scenario: Active idea renders four stage entries
- **WHEN** a candidate idea exists in Closure State active-uncrystallized
- **THEN** no stage entries render on a panel and the stage stays in the machine and the conversation

### Requirement: Stage TODO Repaint Timing And States

No stage-TODO entry SHALL be created, and no panel repaint SHALL occur when stage state changes.

#### Scenario: Stage change triggers single repaint
- **WHEN** the exploration stage advances within a turn
- **THEN** no TODO re-renders and no entry carries a `sai-explore-stage:` marker

# TODO List Progress Rendering Specification

## Purpose
Keep coordinator task-list state visible and current throughout planned worker execution.

## Requirements

### Requirement: render-before-dispatch

No coordinator SHALL render a task list for a planned invocation. The routed progress plan and its panel render are retired, so a coordinator SHALL issue the worker dispatch without a task-list render.

#### Scenario: initial plan render
- **WHEN** a planned invocation begins
- **THEN** the coordinator SHALL render no task list and SHALL issue the worker dispatch directly

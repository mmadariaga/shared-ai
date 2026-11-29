# sai-1-routing-pointers Specification

## Purpose
TBD - created by archiving change consolidate-sai-1-spec-flow. Update Purpose after archive.

## Requirements

### Requirement: Independent visual plans and step machines

The coordinator SHALL treat a visual `progress_plan` and a step machine as independent declarations of its phase, and a routing-only step machine SHALL NOT create a task list or milestone stamp.

#### Scenario: Explore suppresses visual progress rendering

- **WHEN** a supervised phase drives the sai-1 step machine without a visual progress plan
- **THEN** the coordinator SHALL route active-step pointers without rendering a second spec task list or milestone stamps.

### Requirement: Deterministic active-step continuation

A mapped progress continuation SHALL carry the first unmarked mapped step in canonical map order, while feedback and recovery continuations SHALL carry no pointer line.

#### Scenario: A mapped progress event completes one step

- **WHEN** a sai-1 progress event marks a mapped step
- **THEN** the next progress continuation SHALL carry the deterministic `Active step:` pointer for the next unmarked mapped step.

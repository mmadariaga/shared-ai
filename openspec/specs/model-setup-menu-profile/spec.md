# model-setup-menu-profile Specification

## Purpose

TBD - created by archiving change model-setup-menu-order-and-sai-explore-default. Update Purpose after archive.

## Requirements

### Requirement: All-scope rows follow the agreed phase order

The model setup menu All scope SHALL list its rows in this order: the AGENT rows budget-executor, budget-explorer, budget-subagent; then ORCHESTRATOR sai-explore with WORKER sai-expert-worker; ORCHESTRATOR sai-plan with WORKER sai-1-spec-proposal-worker, sai-2-design-worker, sai-2-red-worker; ORCHESTRATOR sai-direct-build with WORKER sai-direct-build-worker, then ORCHESTRATOR sai-build with WORKER sai-3-red-worker, sai-3-green-worker, sai-4-review-worker; ORCHESTRATOR sai-deep-review with WORKER sai-5-security-worker, sai-6-performance-worker, sai-7-accessibility-worker; ORCHESTRATOR sai-backfill with WORKER sai-backfill-worker, ORCHESTRATOR sai-archive with WORKER sai-archive-worker, ORCHESTRATOR sai-merge with WORKER sai-merge-worker, ORCHESTRATOR sai-commit with WORKER sai-commit-worker; then the UTILITY rows sai-retire-docs, sai-retrospective, sai-status, sai-worktree.

#### Scenario: All scope lists the agreed order

- **WHEN** the user opens the All scope of the model setup menu
- **THEN** the rows SHALL appear in the order of the requirement above

#### Scenario: Filtered scopes keep alphabetical order

- **WHEN** the user opens a filtered scope of the model setup menu
- **THEN** its rows SHALL remain in alphabetical order, even when that order coincides with All

### Requirement: Every menu target shows its agreed profile

Every scope of the model setup menu SHALL show, for each target, the agreed context and difficulty values. A target without an agreed profile SHALL show `Unknown`. The agreed values are: budget-executor Small ↑; budget-explorer Medium ↑; budget-subagent Medium ↑; sai-explore Medium ↑↑↑; sai-expert-worker Medium ↑↑↑; sai-plan Medium ↑↑; sai-1-spec-proposal-worker Medium ↑↑; sai-2-design-worker Medium ↑↑; sai-2-red-worker Medium ↑↑↑; sai-direct-build Large ↑↑; sai-direct-build-worker Medium ↑↑↑; sai-build Large ↑↑; sai-3-red-worker Medium ↑↑; sai-3-green-worker Large ↑↑↑; sai-4-review-worker Medium ↑↑; sai-deep-review Large ↑↑↑; sai-5-security-worker Medium ↑↑↑; sai-6-performance-worker Medium ↑↑↑; sai-7-accessibility-worker Medium ↑↑; sai-backfill Medium ↑↑; sai-backfill-worker Medium ↑↑; sai-archive Small ↑↑; sai-archive-worker Small ↑; sai-merge Medium ↑↑; sai-merge-worker Medium ↑↑; sai-commit Small ↑; sai-commit-worker Small ↑; sai-retire-docs Medium ↑↑; sai-retrospective Medium ↑↑↑; sai-status Small ↑; sai-worktree Small ↑.

#### Scenario: Profile shown in a filtered scope

- **WHEN** the user opens the Orchestrators scope of the model setup menu
- **THEN** sai-explore SHALL show Medium and ↑↑↑

#### Scenario: Target without a profile

- **WHEN** a target has no agreed profile
- **THEN** the menu SHALL show `Unknown` for its context and difficulty values

### Requirement: Order and profile are display-only

The row order and the profile values SHALL NOT change any selection identity or any preset. The only default change they accompany is the Claude Code default of `sai-explore` in the `sai-explore-claude-default` capability.

#### Scenario: Selection identity unchanged

- **WHEN** the user selects a target in the menu after the order change
- **THEN** the stored selection identity of that target SHALL be the same as before the change

# code-quality-worker-coverage Specification

## Purpose
Deliver the existing code-quality priority policy explicitly to Apply RED/GREEN, Direct Build, review-fix, and code-authoring merge workers while retaining their existing scope and restrictions.

## Requirements

### Requirement: Apply Code Writers Load the Existing Policy

The shared implement RED/GREEN instructions in `sai/commands/implement/worker-common.md` SHALL explicitly load `sai/policies/code-quality-priority-stack.md` using `Fetch @sai/policies/code-quality-priority-stack.md`. The policy SHALL apply within the assigned Step and existing role restrictions and SHALL grant no additional paths or permissions. GREEN's test-file prohibition SHALL remain in force.

#### Scenario: Both Apply roles receive the policy

- **WHEN** RED or GREEN loads `sai/commands/implement/worker-common.md`
- **THEN** the shared instructions explicitly load the existing policy within the assigned Step and role restrictions without permitting GREEN to edit tests

### Requirement: Direct Build Loads the Policy Within Its Assigned Scope

The Direct Build worker SHALL explicitly load `sai/policies/code-quality-priority-stack.md` using `Fetch @sai/policies/code-quality-priority-stack.md`. The policy SHALL apply within the crystallized block's scope and the worker's existing role restrictions.

#### Scenario: Direct Build receives code-quality guidance

- **WHEN** the Direct Build worker loads its worker contract
- **THEN** the contract explicitly loads the existing policy while retaining the crystallized block's scope and existing role restrictions

### Requirement: Merge Loads the Policy Before Code Authorship

Merge's worker contract (`sai/commands/merge/worker.md`) SHALL require loading `sai/policies/code-quality-priority-stack.md` before authoring a code resolution or a coordinator-authorized code correction. Its test-correction instructions SHALL require the same load before authoring a proposed code correction. The worker's decisions by commit intent, and the integration result the reviewer finds, together with behavior-preservation requirements SHALL prevail over the policy. Application SHALL remain within the conflicted regions and the authorized repairs, and proposed correction guidance SHALL grant no write permission beyond the findings the integrator was sent.

Choosing a complete existing version through `git checkout --ours` or `--theirs` alone SHALL require no policy load.

#### Scenario: Merge authors a resolution

- **WHEN** the merge worker authors a code resolution or a coordinator-authorized code correction
- **THEN** the worker contract requires the existing policy load while preserving the worker's decisions by commit intent, behavior, and the authorized regions

#### Scenario: Merge selects an existing version without authoring code

- **WHEN** merge selects a complete existing version through `git checkout --ours` or `--theirs` and authors no code
- **THEN** the worker contract requires no policy load

#### Scenario: Merge proposes a correction after whole-side selection

- **WHEN** merge authors a proposed code correction after a whole-side-only resolution
- **THEN** the worker contract requires the existing policy load without granting write permission beyond the listed findings

### Requirement: Coverage Remains Single-Sourced and Harness-Equivalent

New worker coverage SHALL reference the existing policy rather than copy its rules. Existing conditional review loads SHALL remain in place. New Fetch references SHALL be limited to the shared implement RED/GREEN instructions, Direct Build, the code-authoring merge stages, and one conditional load in explore's approach comparison (`sai/commands/explore/steps/common.md`), which chooses an approach with the same rule the workers implement it with; artifact-only workers, read-only audits, and generic helpers SHALL receive no new loads.

Tests SHALL verify the intended Fetch-reference holders, merge stage disclosure, and identical shared policy and worker-instruction projection for Claude Code and opencode.

#### Scenario: Policy coverage does not duplicate rules

- **WHEN** the policy coverage tests inspect the instruction surfaces
- **THEN** they verify the intended reference holders and absence of copied policy rules in the newly covered workers

#### Scenario: Merge discloses conditional loads only to code-authoring stages

- **WHEN** the tests read the merge `common`, `resolve`, `reuse`, `final-correction`, and `test-correction` step files
- **THEN** the policy Fetch appears in `resolve` and `test-correction` and in no other merge step file

#### Scenario: Both harnesses receive the same shared instructions

- **WHEN** the install manifest is expanded for Claude Code and opencode
- **THEN** projection tests verify that each harness receives the shared policy and covered worker instructions with unchanged source content

#### Scenario: Explore loads the policy only for a problem with a cause

- **WHEN** explore weighs the approaches to a problem that has a cause to correct
- **THEN** `sai/commands/explore/steps/common.md` directs the load through a marked `Fetch?` line and copies no policy rule list
- **AND** any other idea loads no policy

# explore-preload Specification

## Purpose
TBD - created by archiving change fix-explore-preload-contradiction. Update Purpose after archive.

## Requirements

### Requirement: Step-file scope for the explore boot preload statement

The explore instructions SHALL state that every step file other than `steps/common.md` loads only when a returned `next.follow` names it, and SHALL direct readers to the pipeline step files for worker-binding loads.

#### Scenario: Reader resolves preload ownership without contradiction

- **WHEN** a reader compares the wrapper, bootstrap, and body preload statements
- **THEN** the body wording scopes itself to step files and names the pipeline step files as the binding load points

### Requirement: Single owner for the explore plan-coordinator binding load

The explore flow SHALL load the plan-coordinator binding exactly once, at the Plan - Unattended dispatch point in `sai/commands/explore/steps/pipeline-plan-unattended.md`; neither harness explore wrapper nor the shared explore bootstrap SHALL preload it.

#### Scenario: The Plan route owns the binding load

- **WHEN** the explore command starts on either harness
- **THEN** no worker binding is loaded until a Plan - Unattended selection reaches `pipeline-plan-unattended.md`, which fetches the plan-coordinator binding once

# explore-preload Specification

## Purpose
TBD - created by archiving change fix-explore-preload-contradiction. Update Purpose after archive.

## Requirements

### Requirement: Step-file scope for the explore boot preload statement

The explore instructions SHALL state that every step file other than `steps/common.md` loads only when a returned `next.follow` names it, and SHALL direct readers to the pipeline step files for worker-binding loads.

#### Scenario: Reader resolves preload ownership without contradiction

- **WHEN** a reader compares the wrapper, bootstrap, and body preload statements
- **THEN** the body wording scopes itself to step files and names the pipeline step files as the binding load points

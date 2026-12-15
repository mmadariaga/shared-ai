# direct-build-reviews Specification

## Purpose
TBD - created by archiving change enhanced-direct-build-reviews. Update Purpose after archive.

## Requirements

### Requirement: Empirical Verification Exercises the Runnable Surface
The review SHALL verify requested behavior by exercising the affected flow through the project's runnable surface rather than inferring correctness from the diff alone.

#### Scenario: Behavior exercised instead of inferred
- **WHEN** a capability claims behavior that can be exercised via tests, CLI, script, or app
- **THEN** the review exercises that flow and uses the observed outcome as evidence

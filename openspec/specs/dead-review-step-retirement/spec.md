# dead-review-step-retirement Specification

## Purpose
TBD - created by archiving change remove-dead-review-steps. Update Purpose after archive.

## Requirements

### Requirement: The findings-format validator tool is removed from the source tree

`sai/tools/validate-findings.js` and `test/validate-findings.test.js` SHALL NOT exist in the source tree, and `AGENTS.md`, `sai/policies/tool-resolution.md`, and `sai/policies/artifact-review-contract.md` SHALL NOT reference `validate-findings.js`. The artifact-review findings format SHALL remain checkable through `sai/tools/lint.js artifact-review`.

#### Scenario: no live surface resolves the retired tool

- **WHEN** the tool-resolution policy is read
- **THEN** it names no `validate-findings.js` entry

### Requirement: Retired review-step surfaces follow the managed retirement gate

The manifest SHALL retain sai-class retirement records for both harnesses for tools/validate-findings.js (retired-validate-findings-tool), commands/spec/steps/review.md (retired-spec-review-step), and commands/design/steps/review.md (retired-design-review-step). Historical hashes SHALL remain diagnostic and guarded-uninstall metadata. Installation and project refresh SHALL delete an exact retired review-step regular file only when its content matches a managed variant of the record, SHALL traverse linked ancestor directories below the harness root, and SHALL preserve an unrecognized regular copy with a notice; a directory destination SHALL be skipped.

#### Scenario: Upgrade removes a recognized retired review-step copy
- **WHEN** an install upgrade runs against a harness root whose `sai/tools/validate-findings.js`, `sai/commands/spec/steps/review.md`, or `sai/commands/design/steps/review.md` matches a managed variant of its registered record
- **THEN** the installer retires that copy under the corresponding `retirements` record

#### Scenario: Customized retired review step is preserved
- **WHEN** installation encounters a retired review-step regular file whose content matches no managed variant
- **THEN** it preserves that exact file with a notice naming the skip reason and touches no unrelated path

#### Scenario: Unrecognized retired copy under a linked ancestor is preserved
- **WHEN** a retired review-step destination is reached through a linked ancestor directory and matches no managed variant
- **THEN** installation preserves the file and doctor reports it as an unrecognized retired copy

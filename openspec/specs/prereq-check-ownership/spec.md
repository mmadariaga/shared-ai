# prereq-check-ownership Specification

## Purpose
TBD - created by archiving change prereqs-explore-only. Update Purpose after archive.

## Requirements

### Requirement: No command runs the prerequisite check

No command, coordinator, or worker card SHALL load a prerequisite-check policy, run a prerequisite-check tool, or restate a prerequisite remediation literal. `sai/policies/prereqs-check.md` and `sai/tools/prereqs.js` SHALL NOT exist in the repository. A project that lacks the OpenSpec CLI, the `openspec/` directory, or `schema: sai-workflow` SHALL receive OpenSpec's native error or default templates at first use, escalated per `sai/policies/obstacle-escalation.md`; the `setup` and `doctor` subcommands keep their own checks in `bin/setup.js` and `bin/doctor.js`.

#### Scenario: No card runs a prerequisite check
- **WHEN** the `explore` and `status` bodies, the archive, backfill, implement, and review coordinators, and the design, implement, review, security, performance, accessibility, and spec worker cards are read
- **THEN** none fetches `prereqs-check.md`, `prereqs-paths.md`, or `prereqs.md` or invokes `prereqs.js`

#### Scenario: Implement and review Start steps carry no prerequisite check
- **WHEN** `sai/commands/review/coordinator.md` or `sai/commands/implement/coordinator.md` is read
- **THEN** its Start section has no prerequisite-check step

### Requirement: Prerequisite policies and tool are retired

`sai/policies/prereqs.md`, `sai/policies/prereqs-check.md`, `sai/policies/prereqs-paths.md`, and `sai/tools/prereqs.js` SHALL NOT exist in the repository, and each SHALL be recorded as a retirement for both harness projections in `sai/install-manifest.json`. A card that needs OpenSpec artifacts SHALL read them at their direct paths per `sai/policies/remember.md` § Cost discipline, the single source of that rule.

#### Scenario: Cards read artifacts at direct paths without a path table
- **WHEN** the explore, status, archive, and backfill cards are read
- **THEN** none fetches `@sai/policies/prereqs-paths.md` or `@sai/policies/prereqs.md`

#### Scenario: Prerequisite files are retired
- **WHEN** the repository and install manifest are inspected
- **THEN** the four files are absent and the `retired-policies-prereqs`, `retired-prereqs-check-policy`, `retired-prereqs-paths-policy`, and `retired-prereqs-tool` retirements each cover both the claude and opencode harnesses

### Requirement: Status capability profile drops prereqs.js

The `status-command` capability profile in `sai/install-manifest.json` SHALL NOT grant `node {sai}/tools/prereqs.js`.

#### Scenario: Status profile has no prereqs.js
- **WHEN** the `status-command` profile of `sai/install-manifest.json` is read
- **THEN** it grants the `change-picker.js` and `status.js` node entries and no `prereqs.js` entry

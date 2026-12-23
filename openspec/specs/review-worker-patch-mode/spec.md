# review-worker-patch-mode Specification

## Purpose

TBD - created by archiving change build-expert-and-review-worker-patch. Update Purpose after archive.

## Requirements

### Requirement: Patch mode reviews the stage diff and writes no review file

When the brief of a `/sai-build` review stage says `mode: patch`, the review worker SHALL read the diff from the run base the brief names (the commit the build started from, so the diff holds the changes of every stage and its own earlier patches) for the brief's paths, review it against the change artifacts the brief names, patch only defects that the diff introduces in those paths with the smallest change that fixes each one, report a defect that needs a test or fixture change as a finding without patching it, and write no `review.md`.

#### Scenario: Patch mode writes only the patched paths

- **WHEN** the review worker runs with the brief `mode: patch`
- **THEN** it writes only the patched paths of the brief and does not write `openspec/changes/{change-name}/review.md`

### Requirement: Patches stay in the working tree without a commit

The review worker in patch mode SHALL leave every patch in the working tree and SHALL run no git command that changes the repository.

#### Scenario: Patch left for the expert

- **WHEN** the review worker finishes a patch-mode pass
- **THEN** its patches are in the working tree and no commit is created

### Requirement: The build-review report carries patches and counters

The `build-review` report SHALL carry a completed role field `patches`, a list of entries with an identifier, paths, and a justification, which MAY be empty, and a role field `findings`, a list of entries with an identifier, a location, and an issue, which MAY be empty. A continuation that answers the code owner's retirements SHALL carry a `counters` list of entries with an identifier and an argument, and SHALL change no file for them.

#### Scenario: Empty patch list

- **WHEN** the review worker found nothing to change
- **THEN** its completed report carries an empty `patches` list

#### Scenario: Counter-argument continuation

- **WHEN** the code owner retires a patch and the review worker continues
- **THEN** the report carries a `counters` entry with the identifier and the argument, and no file changes

### Requirement: The report validator accepts the build-review role with its own fields

The worker report validator SHALL accept a `build-review` report with the `patches`, `counters`, and `findings` fields and SHALL limit those fields to that role. The report transport policy SHALL list the `build-review` role with those fields.

#### Scenario: Build-review report with patches validates

- **WHEN** a `build-review` report carries a completed `patches` list
- **THEN** the validator accepts the report

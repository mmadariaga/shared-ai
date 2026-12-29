# build-archive Specification

## Purpose

TBD - created by archiving change build-archive-option. Update Purpose after archive.

## Requirements

### Requirement: The Start round asks whether to archive the change

`/sai-build` SHALL ask the archive question in the Start answer round, after publication and expert, unless the archive answer is already settled by a flag, a recorded answer, or the unattended default. The question SHALL state, before the choice, that an archived change can no longer be reviewed with `/sai-deep-review`.

#### Scenario: Interactive Start asks the archive question

- **WHEN** `/sai-build {name}` starts interactively without `--archive` and no recorded answer
- **THEN** the Start round presents the archive question with the options `Archive the change` and `Keep the change active`, and states the `/sai-deep-review` consequence before the choice

### Requirement: The archive answer resolves from the flag, the recorded answer, then the default

The archive answer SHALL resolve from the `--archive` flag first, then from the answer recorded by the resumed run, then from the default. Under `--unattended` with no flag and no recorded answer, the answer SHALL be `no` and the question SHALL NOT be asked.

#### Scenario: Flag answers the question

- **WHEN** `/sai-build {name} --archive yes` is run
- **THEN** the archive question is not asked and the answer is `yes`

#### Scenario: Recorded yes survives an unattended rerun

- **WHEN** a stopped run recorded `yes` and is rerun with `--unattended` and no `--archive` flag
- **THEN** the run asks nothing and the answer is `yes`

#### Scenario: Unattended run defaults to no

- **WHEN** `/sai-build {name} --unattended` is run with no `--archive` flag and no recorded answer
- **THEN** the run asks nothing and the answer is `no`

### Requirement: A dismissed archive question means no

A dismissed archive question SHALL be recorded as `no`.

#### Scenario: Dismissed question

- **WHEN** the user dismisses the archive question
- **THEN** the answer is `no` and the change stays active

### Requirement: The archive runs only after a completed build with no pending findings

When the archive answer is `yes`, the build SHALL archive the change only after the build is completed and its telemetry is recorded or skipped, and only when no pending finding is recorded. The archive SHALL run before publication. A rerun of an already built change that is not archived counts as a completed build.

#### Scenario: Rerun of an already built change

- **WHEN** `/sai-build {name} --archive yes` reruns a change that is already built, still active, and leaves no pending finding
- **THEN** the change is archived

#### Scenario: Pending findings block the archive

- **WHEN** a build completes with one or more pending findings and the answer is `yes`
- **THEN** the change is not archived, the closing report gives the reason, and the report suggests `/sai-archive {name}`

#### Scenario: Stopped build does not archive

- **WHEN** a build stops, fails, or is blocked before completion with the answer `yes`
- **THEN** the change is not archived and the answer is kept for a rerun

### Requirement: A failed archive does not stop the build

When the archive fails or its plan is refused, the build SHALL remain completed and publication SHALL continue. The closing report SHALL show the error, what stayed uncommitted, and how to finish the archive.

#### Scenario: Archive command fails

- **WHEN** the archive step fails before the change moves
- **THEN** the build stays completed, publication continues, and the closing report shows the error and the `/sai-archive {name}` hint

### Requirement: The archive step does not push

The archive step SHALL create one local commit that holds only the archive paths, SHALL leave the user's previously staged work staged and outside that commit, also when that commit fails, and SHALL NOT amend or push. The publication step SHALL be the only push.

#### Scenario: Archive commit stays local

- **WHEN** the archive succeeds and publication is skipped or fails
- **THEN** the archive commit exists locally, the user's previously staged work remains staged, and `/to-pr` can publish the archive commit

### Requirement: The closing report states the archive outcome

The closing report SHALL state whether the change was archived. When the change was archived, the report SHALL omit the `/sai-archive` hint and SHALL state that `/sai-deep-review` can no longer review the change. When the change was moved but its archive commit failed, the report SHALL list the uncommitted archive paths and tell the user to commit them, in place of the `/sai-archive` hint.

#### Scenario: Archived change

- **WHEN** the build archives the change in this run
- **THEN** the closing report states that the change was archived, omits the `/sai-archive` hint, and states that `/sai-deep-review` can no longer review the change

#### Scenario: Moved but not committed

- **WHEN** the change has moved but its archive commit fails
- **THEN** the closing report lists the uncommitted archive paths and tells the user to commit them

# green-worker-rotation Specification

## Purpose
TBD - created by archiving change green-worker-context-rotation. Update Purpose after archive.

## Requirements

### Requirement: Rotation threshold setting

The implement segment SHALL read the setting `implement.greenHandoffTokens` once, at its start. The setting SHALL be a positive integer. When it is absent, the threshold SHALL be 200000. When it is invalid, including the string `ask`, the segment SHALL show a warning once and use 200000.

#### Scenario: Invalid threshold

- **WHEN** the project sets `implement.greenHandoffTokens` to a value that is not a positive integer
- **THEN** the segment SHALL show one warning and SHALL compare the context figures with 200000

### Requirement: Rotation at step close

The coordinator SHALL measure the GREEN worker's context when it closes each step that the worker worked on, after the review and the commit. It SHALL rotate the worker only when the figure is above the threshold. A step in progress, including its fix rounds, SHALL finish with the same worker even when the worker passes the threshold midway.

#### Scenario: Figure above threshold

- **WHEN** a step closes and the measured GREEN worker context is above the threshold
- **THEN** the coordinator SHALL request a hand-off from that worker and dispose it before the next step starts

#### Scenario: Step in progress passes the threshold

- **WHEN** the worker passes the threshold in the middle of a step
- **THEN** the same worker SHALL finish that step, including its fix rounds, before any rotation

#### Scenario: No step left

- **WHEN** the figure is above the threshold and `tasks.md` has no unchecked task and no audit report in scope has an open fixable finding
- **THEN** the coordinator SHALL request no hand-off and SHALL keep the worker

### Requirement: Successor creation

After a rotation, the coordinator SHALL create the new GREEN worker only when a later step needs production code. Its creation message SHALL carry the normal brief of that step and the path of the hand-off. Each GREEN worker SHALL be measured on its own, so a run MAY rotate several times.

#### Scenario: Later step needs production code

- **WHEN** a step after a rotation needs production code
- **THEN** the coordinator SHALL create a GREEN worker with that step's brief and the hand-off path

### Requirement: Hand-off request and validity

The hand-off SHALL be written by the GREEN worker to the file path that the coordinator gives it in the run directory. A hand-off SHALL be valid only when the worker report is accepted and the file exists and is not empty. The hand-off request SHALL be exempt from the retry and from the attempt that an invalid report or a dead worker otherwise spends.

#### Scenario: Invalid hand-off

- **WHEN** the worker report is invalid, the hand-off file is missing or empty, or the worker is dead
- **THEN** the coordinator SHALL write the summary, SHALL continue the rotation, and SHALL spend no attempt

### Requirement: Pending hand-off recorded

The run state SHALL record the path of a hand-off that no worker has received yet before the old worker is disposed. A resumed run SHALL give that hand-off to the next GREEN worker.

#### Scenario: Resume after interruption

- **WHEN** a run resumes with a recorded pending hand-off
- **THEN** the next GREEN worker SHALL receive that hand-off path as part of its brief

### Requirement: Rotation reason

`sai-state` SHALL accept the worker reason `rotate` when a worker is recorded, so that a rotation is distinct from a replacement after a failure. A rotation SHALL NOT count as an obstacle and SHALL spend no attempt.

#### Scenario: Rotation recorded

- **WHEN** the coordinator records the successor of a rotated GREEN worker with reason `rotate`
- **THEN** `sai-state` SHALL accept the record and the attempt count SHALL stay unchanged

### Requirement: Measurement failure

When the context measurement fails, the run SHALL continue with the same GREEN worker and SHALL show a notice.

#### Scenario: Tool cannot measure

- **WHEN** the context-size tool exits with an error for the GREEN worker
- **THEN** the coordinator SHALL keep the worker and show a notice

### Requirement: Expert stage after rotation

When a rotation left a pending hand-off and no later step created a GREEN worker, the expert stage SHALL create a GREEN worker when none is alive, and that worker SHALL receive the pending hand-off. The implement segment SHALL copy the pending hand-off to the build directory before it removes its run directory. The expert stage SHALL NOT rotate a worker.

#### Scenario: Rotation before expert stage

- **WHEN** the expert stage starts with a pending hand-off and no live GREEN worker
- **THEN** the expert stage SHALL create one GREEN worker that receives the pending hand-off

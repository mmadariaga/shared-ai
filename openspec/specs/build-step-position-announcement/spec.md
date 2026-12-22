# build-step-position-announcement Specification

## Purpose

TBD - created by archiving change announce-build-step-position. Update Purpose after archive.

## Requirements

### Requirement: The build announces the plan step position when a step cycle starts
At the start of each cycle covering all or part of a single plan step, the implement segment SHALL announce "starting step N of M" in the chat language, where N is the step number in `tasks.md` and M is the highest step number in that file.

#### Scenario: A step cycle starts in a new build
- **WHEN** the build starts the cycle of step 1 and the highest step number in `tasks.md` is 8
- **THEN** the chat shows the announcement "starting step 1 of 8" in the chat language

#### Scenario: Two cycles cover parts of one plan step
- **WHEN** two cycles each cover part of step 4 and the highest step number in `tasks.md` is 8
- **THEN** the chat shows "starting step 4 of 8" in the chat language at the start of each cycle

### Requirement: A multi-step cycle announces the range of its steps
When a cycle covers several plan steps, the implement segment SHALL announce the range of those steps at the start of the cycle in the form "steps N-K of M" in the chat language.

#### Scenario: A cycle covers steps 2 and 3
- **WHEN** the build starts one cycle that covers steps 2 and 3 and the highest step number in `tasks.md` is 8
- **THEN** the chat shows the announcement "steps 2-3 of 8" in the chat language

### Requirement: A resumed build keeps the plan step numbers
The implement segment SHALL keep the step numbers of the plan when a build resumes, and SHALL NOT restart the numbering at 1.

#### Scenario: A build resumes at step 5
- **WHEN** the build resumes and starts the cycle of step 5 and the highest step number in `tasks.md` is 8
- **THEN** the chat shows the announcement "starting step 5 of 8" in the chat language

### Requirement: A fix cycle announces no step counter
The implement segment SHALL NOT announce a step counter when a cycle is a fix cycle for a review or audit finding.

#### Scenario: A fix cycle for a review finding starts
- **WHEN** the build starts a fix cycle for a review finding
- **THEN** the chat shows no step position announcement for that cycle

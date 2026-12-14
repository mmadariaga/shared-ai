# implement-green-cycle Specification

## Purpose
Defines how the implement segment of `/sai-build` and `/sai-deep-review` turns the plan tests that `/sai-plan` left red into green tests, one GREEN step at a time, with RED kept only for review and audit findings.

## Requirements

### Requirement: Implement receives one validated change from its caller

The implement coordinator SHALL accept a caller-supplied accepted `change_name`, an optional `parent_branch`, and the successful `sai-state build-open` verdict with the held id and generation as same-session values. It SHALL own no entry validation, resolve no change, run no change picker, ask nothing at Start, parse no `/sai-build` option, and run no opening, dirty-baseline, report-directory, or answer-recording logic. It SHALL use the verdict's run directory, report directory, recorded Implement dirty baseline, and recovered state. The caller SHALL own the startability check through the shared read-only `sai/tools/file-manifest.js startable <change-name> --json --cwd <project-root>`: it SHALL require `proposal.md`, `tasks.md`, and at least one file under `specs/` or a `.openspec.yaml` that sets `skip_specs: true`; it SHALL reject a legacy format, an empty plan, and a step that carries neither `**Tests**` nor `**Closure criterion**`; and it SHALL accept closure-only and valid mixed test-and-closure plans. Its refusal SHALL carry the exact message, with `Run /sai-plan {name} again` guidance for an obsolete plan. `/sai-build` SHALL run this check inside its `invocation.js build` entry verdict, and `/sai-deep-review` SHALL run it before its Assessment pass on the change it resolved. A missing `design.md` SHALL be a deviation, not a stop.

#### Scenario: Caller opening supplies the run resources

- **WHEN** `/sai-build` or `/sai-deep-review` loads the implement coordinator after `build-open`
- **THEN** Implement uses the supplied run directory, report directory, recorded dirty baseline, and recovered state without creating another session or recording answers again

#### Scenario: Recovered opening skips Start setup

- **WHEN** the opening verdict reports `recovered`
- **THEN** Implement follows Resuming with the supplied verdict and skips the remaining Start checks

#### Scenario: Build refuses an earlier-format plan before any write

- **WHEN** `/sai-build` names a change whose `tasks.md` still has `## Required Documentation`
- **THEN** its entry verdict refuses with the tool's earlier-format message and `/sai-plan {name}` guidance, and the run ends before state, questions, writes, or workers

#### Scenario: Deep Review refuses before Assessment

- **WHEN** `/sai-deep-review` has a fixable finding on a change that lacks `tasks.md` or has neither specs nor `skip_specs: true`
- **THEN** it runs no Assessment pass and no fix segment, finalizes the review and audit reports alone, and prints the tool's message at Close

#### Scenario: A closure-only plan is startable

- **WHEN** every step of `tasks.md` carries `**Closure criterion**` and no step carries `**Tests**`
- **THEN** the startability check answers `ok: true` and the implementation proceeds

#### Scenario: A missing design is a deviation

- **WHEN** a startable change has no `design.md`
- **THEN** the implement coordinator records the missing design as a deviation and does not stop

### Requirement: Implement checks that the plan tests are still red

Before the first step, using the dirty baseline recorded by the caller's opening and without running any baseline suite, the coordinator SHALL run each unclosed step's `**Test Command**` and SHALL check that every plan test is still red by assertion and every `[regression guard]` passes. A test that now fails to compile, or already passes without being a guard, SHALL be the obstacle `plan-tests`, whose approach is the fix RED realigning the test to the spec, recorded as a deviation. Every plan test SHALL be green at Close.

#### Scenario: The branch changed after the plan

- **WHEN** a plan test fails to compile at the start of the build
- **THEN** the coordinator treats it as the obstacle `plan-tests`, has the fix RED realign it, and records a deviation

### Requirement: Each step is a GREEN, review, and commit cycle over its plan tests

Each step SHALL be one GREEN, review, and commit cycle, normally one `## Step N` of `tasks.md`. Its brief SHALL carry the goal, the task ids, the step's scenarios, the step's tests and `**Test Command**` or its closure criterion, `**Files Affected**`, and `**What Changes**`, the `path :: signature` entries of `design.md` `## Target State` that the step's tests exercise or that its files touch, the spec files the step's scenarios belong to, and the production paths GREEN may write: for a step with tests, the paths of those `path :: signature` entries and any other production file the step's behavior needs; for a step without tests, its `**Files Affected**`. The brief SHALL never name a test path among the writable paths and SHALL carry no `## Required Documentation` entries. GREEN SHALL be closed when the step's own `**Test Command**` and the tests that the test selection adds for the files the step changed (or the full suite, when the selection cannot be trusted) pass, and no test file and no stub signature the tests depend on changed since the step began; a selected test that `tasks.md` lists under a later step MAY stay red or turn green early. The coordinator SHALL NOT run the tests of every earlier step as a separate rule. A step with a closure criterion SHALL be closed when the review confirms the criterion holds. The run SHALL end with every test of the change green.

A verification-only step, one whose `**Files Affected**` holds only the `None` sentinel (`None — no files affected`), SHALL be an exception to that cycle: the coordinator SHALL check it and close it with no GREEN dispatch, running or reading what its `**Closure criterion**` names, and SHALL commit it like any other step. A criterion that does not hold SHALL be an obstacle of the step with its budget of 3 attempts, and the coordinator SHALL correct the criterion itself only when the evidence shows the criterion is wrong, recording the correction as a deviation.

#### Scenario: Earlier tests stay green

- **WHEN** GREEN finishes step 3 and the selection for the files it changed includes a test of step 1
- **THEN** the coordinator runs step 3's `**Test Command**` plus the selected tests, and closes the step only when step 3's tests and that test of step 1 pass

#### Scenario: A later step's test turns green early

- **WHEN** GREEN's work for step 2 makes a test of step 4 pass
- **THEN** the step still closes, and step 4's test stays part of the final check

#### Scenario: GREEN modifies a test file

- **WHEN** the step's tests pass after GREEN but a test file or a stub signature the tests depend on changed since the step began
- **THEN** the coordinator restores it and counts the change as an attempt of the step

#### Scenario: The writable paths of a step with tests

- **WHEN** the coordinator writes the brief of a step with tests whose tests exercise a symbol of a `path :: signature` entry
- **THEN** the brief names that entry's path among the writable paths and names no test path

#### Scenario: A verification-only step closes without GREEN

- **WHEN** a step's `**Files Affected**` holds only `None — no files affected`
- **THEN** the coordinator checks its `**Closure criterion**`, creates no GREEN worker for it, and commits the step with its `**Verified**` field like any other closed step

#### Scenario: A verification-only criterion does not hold

- **WHEN** the coordinator checks a verification-only step's criterion and it does not hold
- **THEN** it opens an obstacle of the step with the 3-attempt budget and corrects the criterion only when the evidence shows the criterion itself is wrong, recording the correction as a deviation

### Requirement: GREEN escalates a wrong test instead of changing it

When GREEN needs to change a test or a stub signature the tests depend on, it SHALL change neither and SHALL report `needs_input`. The coordinator SHALL decide from the spec and the code, SHALL have the fix RED correct a test it judges wrong and record the deviation, and SHALL ask the user only when neither the spec nor the code settles it.

#### Scenario: The spec settles a disputed test

- **WHEN** GREEN reports a plan test it cannot pass without changing it, and the spec shows the test is wrong
- **THEN** the coordinator has the fix RED correct the test, records a deviation, and continues without asking the user

### Requirement: The fix RED serves only findings and corrected plan tests

The fix RED (`sai-3-red-worker`) SHALL be created only when a review or audit finding needs a new test or a plan test must be corrected, so a run over the plan tests alone creates no fix RED. A finding that needs a new test SHALL go through the fix RED and then GREEN; a finding that needs no test SHALL go straight to GREEN. A finding whose fix touches only plan artifacts (`proposal.md`, `specs/`, `design.md`, or `tasks.md`) SHALL be applied by the coordinator in the finding's step, with no GREEN dispatch and no fix RED: the step keeps its review and its commit, and the commit carries the fix with the finding's fixed mark. GREEN and the fix RED SHALL be created when the first step needs production code or a test. `red-steps@1` SHALL serve only the plan RED and the fix RED.

#### Scenario: A finding that needs a test

- **WHEN** a review finding describes behavior that no test pins
- **THEN** the fix RED writes a test that fails by assertion on the current code before GREEN fixes the finding

#### Scenario: A run with no findings

- **WHEN** a build runs over the plan tests and the review leaves no finding that needs a test
- **THEN** no fix RED worker is created

#### Scenario: A finding whose fix touches only plan artifacts

- **WHEN** an open fixable finding's fix touches only `proposal.md`, `specs/`, `design.md`, or `tasks.md`
- **THEN** the coordinator applies the fix in the finding's step with no GREEN dispatch, commits it with the finding's fixed mark, and creates no GREEN and no fix RED for it

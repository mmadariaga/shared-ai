# implement-green-cycle Specification

## Purpose
Defines how the implement segment of `/sai-build` and `/sai-deep-review` turns the plan tests that `/sai-plan` left red into green tests, one GREEN step at a time, with RED kept only for review and audit findings.

## Requirements

### Requirement: Implement receives one validated change from its caller

The implement coordinator SHALL accept a caller-supplied accepted `change_name`, an optional `parent_branch`, and the successful `sai-state build-open` verdict with the held id and generation as same-session values. It SHALL own no entry validation, resolve no change, run no change picker, ask nothing at Start, parse no `/sai-build` option, and run no opening, dirty-baseline, report-directory, or answer-recording logic. It SHALL use the verdict's run directory, report directory, recorded Implement dirty baseline, and recovered state. The caller SHALL own the startability check through the shared read-only `sai/tools/file-manifest.js startable <change-name> --json --cwd <project-root>`: it SHALL require `proposal.md`, `tasks.md`, and at least one file under `specs/` or a `.openspec.yaml` that sets `skip_specs: true`; it SHALL reject an incomplete-plan marker, a legacy format, an empty plan, and a step that carries neither `**Tests**` nor `**Closure criterion**`; and it SHALL accept finished closure-only and valid mixed test-and-closure plans. Its refusal SHALL carry the exact message, with `Run /sai-plan {name} again` guidance for an obsolete plan. `/sai-build` SHALL run this check inside its `invocation.js build` entry verdict, and `/sai-deep-review` SHALL run it before its Assessment pass on the change it resolved. A missing `design.md` SHALL be a deviation, not a stop.

#### Scenario: Caller opening supplies the run resources

- **WHEN** `/sai-build` or `/sai-deep-review` loads the implement coordinator after `build-open`
- **THEN** Implement uses the supplied run directory, report directory, recorded dirty baseline, and recovered state without creating another session or recording answers again

#### Scenario: Recovered opening skips Start setup

- **WHEN** the opening verdict reports `recovered`
- **THEN** Implement follows Resuming with the supplied verdict and skips the no-work check, and its Git baseline answers `existing`

#### Scenario: No work resolves no test command

- **WHEN** every task is checked and no scoped report holds an open fixable finding
- **THEN** Implement completes without resolving the test command or running a test, still records a missing design as a deviation, and leaves the pending stages and the final verification to its caller

#### Scenario: The test command is resolved once and reused

- **WHEN** the first step that runs tests is reached
- **THEN** the coordinator resolves the test command once, writes its answer to `test-command.json` in the build directory, and every later step and the caller's final verification reuse it

#### Scenario: A lost report directory after compaction stops with a rerun

- **WHEN** the coordinator resumes after a compaction and the last report directory of the run view that `implement-inspect --generation` returns no longer exists
- **THEN** it stops with `Rerun /sai-{caller} {name}`, dispatching no worker and calling no second `build-open`

#### Scenario: Build refuses an earlier-format plan before any write

- **WHEN** `/sai-build` names a change whose `tasks.md` still has `## Required Documentation`
- **THEN** its entry verdict refuses with the tool's earlier-format message and `/sai-plan {name}` guidance, and the run ends before state, questions, writes, or workers

#### Scenario: Deep Review refuses before Assessment

- **WHEN** `/sai-deep-review` has a fixable finding on a change that lacks `tasks.md` or has neither specs nor `skip_specs: true`
- **THEN** it runs no Assessment pass and no fix segment, finalizes the review and audit reports with no code change, and the root `SAI_LEARNINGS.md` when it has a pending change, and prints the tool's message at Close

#### Scenario: A closure-only plan is startable

- **WHEN** every step of a finished `tasks.md` carries `**Closure criterion**` and no step carries `**Tests**`
- **THEN** the startability check answers `ok: true` and the implementation proceeds

#### Scenario: A missing design is a deviation

- **WHEN** a startable change has no `design.md`
- **THEN** the implement coordinator records the missing design as a deviation and does not stop

#### Scenario: A provisional plan cannot start

- **WHEN** a provisional plan looks complete apart from the marker
- **THEN** the caller refuses it before implementation

### Requirement: Implement checks each step's plan tests when the step starts

At the start of each test-bearing step, before GREEN and without running any baseline suite, the coordinator SHALL run that step's own `**Test Command**`; on recovery it SHALL first reconcile actual progress, never reopen a committed step, and keep attempts and escalations. Each plan test SHALL fail by assertion on the behavior under test, and every `[regression guard]` SHALL pass. A test that fails to compile or import SHALL be the obstacle `plan-tests`, whose approach is the fix RED realigning the test, recorded as a deviation. A test that already passes SHALL be kept when it correctly verifies its requirement; the fix RED SHALL correct it only when it is incorrect or insufficient, never merely to make it fail. When every test of the step passes and the required behavior is covered (early green, or partial work of an interrupted run), the step SHALL close without GREEN, keeping its review, its commit, and a recorded deviation. Every plan test SHALL be green at Close.

#### Scenario: The branch changed after the plan

- **WHEN** a plan test fails to compile when its step starts
- **THEN** the coordinator treats it as the obstacle `plan-tests`, has the fix RED realign it, and records a deviation

#### Scenario: A passing test that verifies its requirement is kept

- **WHEN** a plan test already passes when its step starts and it correctly verifies its scenario
- **THEN** the coordinator keeps it unchanged and sends nothing to the fix RED

#### Scenario: An all-green step closes without GREEN

- **WHEN** every test of a step passes when the step starts and together they cover the required behavior
- **THEN** the step closes with no GREEN dispatch, after a review of the existing production code and tests behind its scenarios (no artificial change is required), its commit, and a deviation

#### Scenario: Later steps are checked when they are reached

- **WHEN** step 1 starts
- **THEN** only step 1's tests run, and a defect in step 3's tests surfaces when step 3 starts

### Requirement: Each step is a GREEN, review, and commit cycle over its plan tests

Each step SHALL be one GREEN, review, and commit cycle, normally one `## Step N` of `tasks.md`. Its brief SHALL carry the goal, the task ids, the step's scenarios, the step's tests and `**Test Command**` or its closure criterion, `**Files Affected**`, and `**What Changes**`, the `path :: signature` entries of `design.md` `## Target State` that the step's tests exercise or that its files touch, the spec files the step's scenarios belong to, and the production paths GREEN may write: for a step with tests, the paths of those `path :: signature` entries and any other production file the step's behavior needs; for a step without tests, its `**Files Affected**`. The brief SHALL never name a test path among the writable paths and SHALL carry no `## Required Documentation` entries. GREEN SHALL iterate with the step's approved check through the shared execution-proof tool and return the receipt of its last run, with no second successful execution; the proof SHALL be approved before the first task that needs an approvable worker check, whether GREEN or a fix RED correction comes first. The coordinator SHALL verify the receipt against its held approval and broker key, the accepted report, and the current inputs, where only the inputs of the selected checks that verified cover a changed path, and SHALL add the step's `**Test Command**` to its one run of selected tests only when that proof is missing, stale, or does not cover a changed path; a failed check SHALL stay a failure. After GREEN's report and after each fix round, the coordinator SHALL compute the test selection over the step's cumulative changes and run only the selected tests that valid current proof does not cover (the degraded set, never the full suite, when the selection cannot be trusted). GREEN SHALL be closed when the step's own tests and the selected tests pass, and no test file and no stub signature the tests depend on changed since the step began; a selected test that `tasks.md` lists under a later step MAY stay red or turn green early. The coordinator SHALL NOT run the tests of every earlier step as a separate rule. A step with a closure criterion SHALL be closed when the review confirms the criterion holds. The run SHALL end with every test of the change green.

A verification-only step, one whose `**Files Affected**` holds only the `None` sentinel (`None — no files affected`), SHALL be an exception to that cycle: the coordinator SHALL check it and close it with no GREEN dispatch, running or reading what its `**Closure criterion**` names, and SHALL commit it like any other step. A criterion that does not hold SHALL be an obstacle of the step with its budget of 3 attempts, and the coordinator SHALL correct the criterion itself only when the evidence shows the criterion is wrong, recording the correction as a deviation.

#### Scenario: Earlier tests stay green

- **WHEN** GREEN finishes step 3 and the selection for the files it changed includes a test of step 1
- **THEN** the coordinator verifies GREEN's proof of step 3's `**Test Command**`, runs the selected test of step 1 itself, and closes the step only when both pass

#### Scenario: Missing proof is run independently

- **WHEN** GREEN's report carries no receipt, or GREEN changed a file outside the inputs of the checks that verified
- **THEN** the coordinator runs the step's `**Test Command**` itself, once, in the same run as the selected tests, and uses that result

#### Scenario: A later step's test turns green early

- **WHEN** GREEN's work for step 2 makes a test of step 4 pass
- **THEN** the step still closes, and step 4's test stays part of the final check

#### Scenario: GREEN modifies a test file

- **WHEN** the step's tests pass after GREEN but a test file or a stub signature the tests depend on changed since the step began
- **THEN** the coordinator restores it and counts the change as an attempt of the step

### Requirement: Step Git goes through the shared Git proof tool

The coordinator SHALL record the Git baseline of the shared Git proof tool (`plan-git.js --build-dir`) once per build directory, chained on `build_base` inside `/sai-build` and on `build_head`, or `build_base` when none is recorded, inside `/sai-deep-review`, with the Implement dirty baseline protected; a worker change to a dirty-baseline path SHALL be force majeure. Around every fix RED and GREEN intervention it SHALL take a `snapshot` and classify the delta with `scope` against the worker's write surface (the brief's writable paths plus the production files the worker names), its reported paths, and, for GREEN, the step's tests as guarded paths. An unreported change inside the surface SHALL be adopted and noted with no extra worker turn; a touched test or fixture SHALL be restored by the tool to its content from before GREEN (a prior fix RED edit included) and a changed stub signature SHALL go back to GREEN to undo by editing, each counted as an attempt, and an uncertain attribution or an intervening change SHALL restore nothing and be an obstacle; each checkpoint SHALL refuse a worker path whose content changed after `scope` accepted it; any other changed path outside the dirty baseline, the run directory, and the surface SHALL be neither committed nor undone and SHALL be escalated as force majeure. Each step SHALL be committed with its own Conventional Commits message through the tool's `checkpoint`, in a private index that leaves ignored, dirty-baseline, and unrelated staged paths untouched, chained on the branch and never squashed by Implement; an interrupted commit SHALL be completed from its pending record, never repeated. A leftover path the run owns SHALL go into a follow-up commit of the same step with a deviation. Deep Review's handed-over reports SHALL enter the first step's commit.

#### Scenario: An unreported production file inside the surface is adopted

- **WHEN** GREEN changes a production helper inside its writable paths without listing it
- **THEN** the coordinator adopts it as GREEN's, notes it, and commits it with the step

#### Scenario: A foreign change outside the surface is escalated

- **WHEN** a file outside the dirty baseline, the run directory, and the worker's surface changes during GREEN's turn and no report claims it
- **THEN** the coordinator commits nothing of it, undoes nothing, and escalates it as force majeure

#### Scenario: User-staged work survives a step commit

- **WHEN** the user has an unrelated file staged and a step commits
- **THEN** the step commit leaves it out and it stays staged with the same bytes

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

#### Scenario: A missing test of existing behavior closes without GREEN

- **WHEN** the fix RED's new test passes on unchanged production code and the coordinator's own run and review show it demonstrates the behavior
- **THEN** the coordinator commits the test, records a deviation, and closes the finding without GREEN; a skipped or broken test is never accepted

#### Scenario: A run with no findings

- **WHEN** a build runs over the plan tests and the review leaves no finding that needs a test
- **THEN** no fix RED worker is created

#### Scenario: A finding whose fix touches only plan artifacts

- **WHEN** an open fixable finding's fix touches only `proposal.md`, `specs/`, `design.md`, or `tasks.md`
- **THEN** the coordinator applies the fix in the finding's step with no GREEN dispatch, commits it with the finding's fixed mark, and creates no GREEN and no fix RED for it

### Requirement: Implement records each worker handle at creation and disposes recorded handles on resume

The implement coordinator SHALL emit `record` with `ref=worker`, the role, the handle, and the reason right after it creates a RED or GREEN worker, because the creation call returns the handle, with no ready handshake between creation and record. After a context compaction or a `recovered` opening, before it creates a worker with reason `resume`, it SHALL dispose the role's last recorded `handle` from the run view in one same-turn batch, as `sai/policies/subagent-coordinator.md` § Dispose says: the native stop and one `dispose.js` call with that handle and its report directory taken from `run.report_dirs`, which renames the directory and closes the handle's warming chains. A `No task found` or `none` answer, or an already-ended worker, SHALL count as disposed and spend no attempt; any other failure SHALL print one notice and the run SHALL go on. A watch started before the compaction is conversation state and SHALL NOT be stopped; an opencode-routed worker whose `Bash` task id was lost SHALL be stopped by `dispose.js` from its session alone.

#### Scenario: A resumed run disposes the old worker before creating its replacement

- **WHEN** the coordinator resumes after a compaction and the run view records a GREEN `handle`
- **THEN** it issues the native stop and the `dispose.js` call for that handle in one same-turn batch before it creates the GREEN worker with reason `resume`

#### Scenario: An already-ended recorded worker spends no attempt

- **WHEN** the stop call for a recorded handle answers `No task found` or `none`
- **THEN** the worker counts as disposed, no obstacle attempt is spent, and the `resume` worker is created

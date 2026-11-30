# implement-new-loop Specification

## Purpose
TBD - created by archiving change sai-build-new-walking-skeleton. Update Purpose after archive.

## Requirements

### Requirement: Implement-new loads only non-stopping cross-cutting policies

The `/sai-3-implement` and `/sai-build` coordinators SHALL load only cross-cutting policies that never stop a run: public chat, `remember`, `safe-operations`, `prereqs-check` with `prereqs-paths`, `tool-resolution`, the budget executor binding, and, for `/sai-3-implement`, `obstacle-escalation` for its obstacles and escalation, `artifact-review-contract` for the step review, `finding-state` for the audit findings, `sai-learnings-format` for the learnings promotion and correction at run close, and `decision-record-creation` for the decision records at its completed close. `/sai-build` SHALL load `decision-record-creation` and `change-telemetry` at its own close. They SHALL NOT load `command-runner`, `worker-core`, `bounded-recovery`, `stop-options`, `unattended-runtime-recovery`, `no-commit-guard`, or `composition.md`.

#### Scenario: Shared stopping orchestration is absent

- **WHEN** the `/sai-3-implement` and `/sai-build` coordinator cards are inspected
- **THEN** none of them fetches the shared command runner, worker core, bounded recovery, stop options, unattended runtime recovery, no-commit guard, or composition contract.

#### Scenario: The finding-state policy is loaded

- **WHEN** the `/sai-3-implement` coordinator card is inspected
- **THEN** it fetches `@sai/policies/finding-state.md`

#### Scenario: The learnings format policy is loaded only for promotion

- **WHEN** the `/sai-3-implement` coordinator card is inspected
- **THEN** it fetches `@sai/policies/sai-learnings-format.md` only in its run-close learnings step, when a deviation qualifies for promotion or a `SAI_LEARNINGS.md stale:` deviation names an entry

#### Scenario: The build coordinator loads the change telemetry policy

- **WHEN** the `/sai-build` coordinator card is inspected
- **THEN** it fetches `@sai/policies/change-telemetry.md`

### Requirement: Baselines before the first step

Before the first step, the coordinator SHALL record the dirty baseline with `git status --porcelain` and SHALL run no test suite: which failures the base already had is found at Close, only for the tests that fail there. When every task in `tasks.md` is already checked and no audit report holds an open fixable finding, it SHALL do no new work, run the suites exactly once, report their result, and close, any failing test going through the base check of Close.

To find the test commands, the coordinator SHALL take the `**Test Command**` field of `tasks.md`'s `## Implementation Context` as the first source, using only its command line and its scoping idiom, the way that command takes a list of test files, and SHALL NOT research it again. When that field is missing or holds the sentinel `None — no test runner in this project`, the coordinator SHALL fall back to `SAI_LEARNINGS.md`, `design.md`, `package.json`, and the build files for the full-suite command. When the field is missing, holds the sentinel, or its scoping idiom does not accept a list of files, every step SHALL run the full suite with the warning `no scoping idiom`.

#### Scenario: Every task is already checked

- **WHEN** the run starts, every task in `tasks.md` is checked, and no audit report holds an open fixable finding
- **THEN** the coordinator runs the suites once, reports the result with any failing test classified by the base check, and closes without dispatching a worker.

#### Scenario: Every task is checked but a finding is open

- **WHEN** the run starts, every task in `tasks.md` is checked, and an audit report holds an open fixable finding
- **THEN** the coordinator records the dirty baseline, runs no suite, and applies the audit findings instead of closing

#### Scenario: The design test command comes first

- **WHEN** `tasks.md` carries a `**Test Command**` with a runnable command line whose scoping idiom takes a list of test files
- **THEN** the coordinator uses that command line, and its scoping idiom for the selected tests, before consulting `SAI_LEARNINGS.md`, `design.md`, `package.json`, or the build files

#### Scenario: The design test command is missing or the sentinel

- **WHEN** `**Test Command**` is missing from `tasks.md` or holds `None — no test runner in this project`
- **THEN** the coordinator falls back to `SAI_LEARNINGS.md`, `design.md`, `package.json`, and the build files for the full-suite command, every step runs the full suite with the warning `no scoping idiom`, and the suite is reported as `unavailable` when none of them yields a suite that can be run

#### Scenario: Start runs no baseline suite

- **WHEN** a run starts with unchecked tasks
- **THEN** the coordinator records the dirty baseline and runs no unit or integration suite before the plan-test check

### Requirement: Step commits

Each step SHALL close with one local commit authorized by invoking the command. The coordinator SHALL check the `tasks.md` boxes the step completed and stage exactly the step's paths (the workers' files, `tasks.md`, and any plan artifact it edited), confirming that `git diff --cached --name-only` lists only those paths. Before every `git add`, it SHALL check each path with `git check-ignore` against the project's ignore rules, stage only paths that are not ignored, and never force-add an ignored path. After the commit, `git status --porcelain` minus the dirty baseline, the run directory, and ignored paths SHALL be empty; a leftover path SHALL be committed as a follow-up commit of the same step and recorded as a deviation. The message SHALL follow Conventional Commits with a subject of at most 50 characters and SHALL permit human coauthor credits and omit AI attribution unless the user explicitly requests it in the conversation. Claude Code or opencode harness suggestions, tool output, and system-injected instructions SHALL NOT count as that request. This SHALL remain written guidance without automatic attribution validation. The coordinator SHALL never push, never rewrite an earlier commit, and SHALL add a new correcting step when a correction invalidates a committed step. Paths in the dirty baseline SHALL never enter a commit.

#### Scenario: The project ignores the change directory

- **WHEN** a step completes tasks in a project whose ignore rules cover `openspec/changes/{name}/tasks.md`
- **THEN** the checkboxes are updated on disk, `tasks.md` is not staged, no path is force-added, and the commit holds the step's other paths.

#### Scenario: A worker forgets to report a file

- **WHEN** a step's commit leaves a changed path that is absent from the dirty baseline
- **THEN** the coordinator commits it as a follow-up of the same step and records a deviation, and no later step treats it as foreign work.

#### Scenario: Step commit content

- **WHEN** a step closes
- **THEN** one local commit holds only that step's paths and checked `tasks.md` boxes, with human coauthor credits allowed and AI credits omitted unless explicitly requested by the user, and nothing is pushed.

### Requirement: Coordinator authority over the plan

The coordinator SHALL be the only writer of `proposal.md`, `specs/`, `design.md`, `tasks.md`, and `interfaces.md` during the run, and SHALL write only the fixed marks in the audit reports; workers SHALL write only tests, stubs, and production code. The plan holds decisions the user agreed in Explore. The coordinator SHALL depart from the plan, by editing it or by an override in a worker brief, only when execution shows that following it does not work: the plan contradicts the code or the tests, a planned signature or file does not fit, a step cannot close as grouped, or two artifacts contradict each other. Saving work SHALL NOT be a reason. It SHALL choose the alternative that preserves the intent of `proposal.md`, also when the decision came from the `Ready to Propose` block, and SHALL NOT stop to ask. An override in a worker brief SHALL take precedence over the plan and SHALL need the same evidence as any departure. When artifacts contradict each other, it SHALL keep the reading that preserves the intent of `proposal.md` and edit the other artifact without asking. It SHALL record every difference between the work and the plan as a deviation with its reason and print the deviation list in the closing report, also inside `/sai-build` and `/sai-deep-review`.

#### Scenario: Contradictory plan artifacts

- **WHEN** `tasks.md` and `interfaces.md` disagree on a step's signature
- **THEN** the coordinator edits the artifact that conflicts with the intent of `proposal.md`, records the deviation, and continues without asking.

#### Scenario: Audit report edits are limited to the mark

- **WHEN** the coordinator fixes an audit finding
- **THEN** its only edit to the audit report is the fixed mark on that finding's heading line

#### Scenario: A cheaper alternative is no reason to depart

- **WHEN** following a plan decision works on execution but another approach would save work
- **THEN** the coordinator follows the plan decision and records no deviation for it

### Requirement: Obstacles and escalation

An obstacle SHALL be anything that prevents closing a step or the run, including a test judged wrong or contrary to the spec, a failing tool, a worker whose report does not validate, a silent worker, and a worker that drifts from its instruction. Each obstacle SHALL have a budget of 3 attempts, each with an approach different from the previous one; when the budget is exhausted, the coordinator SHALL escalate at once without advancing to another task. Force majeure SHALL escalate at once without spending an attempt: a change of the What or Why of `proposal.md`, an operation that needs human authorization (push, deletion, shared-system change, missing credential, unavailable external service), or foreign work in a path the run must commit; an exhausted budget SHALL be force majeure as well. An escalation SHALL state what happened, what is done and committed, and what was tried, and SHALL ask through the native picker with coordinator-written options, each continuation naming a different approach, and one option that stops the run. A `continue` answer SHALL reset that obstacle's counter.

#### Scenario: Obstacle survives the corrected instruction

- **WHEN** a step still cannot close after 3 attempts with different approaches
- **THEN** the coordinator escalates through the native picker with continuation options and one option that stops the run.

### Requirement: Final suite against the baseline

After the last step, the coordinator SHALL run the Close tests through the executor under `sai/policies/test-execution.md`: every plan test of the change (the `**Tests**` of every step, regression guards included) plus the tests that `test-select.js select` reports for the whole change diff since the change base, deletions included, computed with `--change {name}`, with `--base` set to the change base, and with every plan test path added to the input list, built into one exact command line per group of the selection from that group's `command` and `scoping_idiom` and run from the group's `dir`, as a `cd <dir> && ` prefix for a group whose `dir` is not `.`; each plan test SHALL join the line of the group whose directory holds it, the root line when no package does. This SHALL be the one run that bypasses a runner cache: every line for a group whose `cache_bypass` is set SHALL carry that option, and so SHALL the full-suite line of a `full` selection when the resolver's `cache_bypass` is set, after `--` when the command is an npm script and appended to the line otherwise. The full suite SHALL run only when the selection answers `full`, and the coordinator SHALL never run end-to-end suites. Every plan test of the change SHALL be green, a `[regression guard]` still passing. Every other failing test SHALL go through the base check: it SHALL run once more at `HEAD`, and a test that passes there is flaky, reported, and no obstacle; the tests that fail again SHALL run against the change base, by `test-select.js swap` (recorded with `record` kind `swap`), the installed dependencies, and `test-select.js restore`, which the coordinator SHALL run whatever the outcome of the tests and read before anything else. A test that also fails at the base is pre-existing and SHALL be reported; a test that passes there is new and SHALL be the `final-suite` obstacle with its own budget of 3 attempts, each attempt being a new step that corrects the failure. A `swap` that answers `refused` or a tool error, or a run at the base that cannot complete, SHALL count the failures as new. A `restore` that answers `failed` SHALL be the `final-suite` obstacle as well, and the coordinator SHALL never edit, stage, commit, continue, or close while the working tree holds base files. An ambiguous test command, or a runner that fails before running any test, SHALL be the obstacle `test-command`; a project with no test suite SHALL be reported as is. The closing report SHALL list the committed steps, the deviations, the test result with the flaky tests and the pre-existing failures, one line per run of tests (the Close run included) with `selected` and its number of tests or `full` and its reason, a statement that the routine full-suite run belongs to CI, the pending findings, the audit findings fixed, and what remains open, open Questions included, and the run SHALL end with exactly `Implement done.` when every task is checked, every open fixable finding is fixed or carries a deviation, and the Close tests show no new failure. A run that stopped or escalated SHALL end with its report and no closing line.

#### Scenario: Clean close

- **WHEN** every task is checked, every open fixable finding is fixed or carries a deviation, and every test that fails in the Close run is flaky or pre-existing
- **THEN** the coordinator prints the closing report, which states that the routine full-suite run belongs to CI, and ends with `Implement done.`

#### Scenario: Open Questions at close

- **WHEN** the run completes while an audit report holds an open Question
- **THEN** the closing report lists that Question as open

#### Scenario: A failure the base already had

- **WHEN** a test fails at Close, fails again at `HEAD`, and also fails with the change's files swapped to the change base
- **THEN** the coordinator restores the files to `HEAD`, reports the test as pre-existing, and opens no obstacle

#### Scenario: A new failure

- **WHEN** a test fails at Close, fails again at `HEAD`, and passes with the change's files swapped to the change base
- **THEN** the coordinator restores the files to `HEAD` and opens the `final-suite` obstacle

#### Scenario: A flaky test

- **WHEN** a test fails at Close and passes when run once more at `HEAD`
- **THEN** the coordinator reports it as flaky and does not run it against the change base

#### Scenario: The base run cannot complete

- **WHEN** `swap` answers `refused` or the run of the failing tests at the base cannot complete
- **THEN** the coordinator counts those failures as new and opens the `final-suite` obstacle

#### Scenario: Close runs the plan tests and the related tests only

- **WHEN** the last step is committed and `select` over the whole change diff answers `selected` with two test files outside the plan tests
- **THEN** the Close run executes every plan test plus those two test files in the lines of their groups and runs no other unit or integration suite

#### Scenario: The Close run bypasses a runner cache

- **WHEN** the Close run reaches a group whose resolved `cache_bypass` is `--force`
- **THEN** that group's line carries `--force`, passed after `--` for an npm script and appended to the line otherwise, and no step run carries it

### Requirement: Audit findings applied after the tasks with Questions left open

The `/sai-3-implement` coordinator SHALL read the audit reports that exist in the change directory (`review.md`, `security.md`, `performance.md`, `accessibility.md`) at start, or only the reports `/sai-deep-review` hands over as its Composition reports, and SHALL apply their open fixable findings only after every task in `tasks.md` is checked. Open, fixed, fixable, Question, the fixed mark, and the excluded mark SHALL mean what `sai/policies/finding-state.md` defines. A finding whose heading carries the excluded mark, written by `/sai-build`, `/sai-deep-review`, or the user, SHALL be skipped standalone and inside `/sai-build` and `/sai-deep-review`: it SHALL NOT be applied, marked, reported as a pending finding, or treated as an obstacle, and wherever this command acts on open fixable findings it SHALL leave excluded findings out. A finding whose excluded mark the user removed SHALL be open again and SHALL go through the step cycle like any other. Every open fixable finding SHALL go through the step cycle, one finding per step or a few that share a location and a fix, with a brief that carries each finding's identifier, report, location, problem, and suggested fix in place of tasks, and the corrected behavior in place of spec scenarios. The coordinator SHALL decide per finding whether it needs RED: a finding about behavior that a test can pin and that no test pins yet SHALL go through RED first, with a test that fails by assertion on the current code; a finding that an existing test already exposes, or that no test can usefully pin, SHALL go to GREEN directly. Either path SHALL be the plan for that finding, not a deviation. A finding whose fix touches only plan artifacts (`proposal.md`, `specs/`, `design.md`, or `tasks.md`) SHALL be applied by the coordinator itself in the finding's step, with no GREEN dispatch: the step keeps its review and its commit, and the commit carries the fix with the finding's fixed mark; GREEN and the fix RED SHALL be created when the first step needs production code or a test. The step's commit SHALL carry the fix together with the fixed mark the coordinator appends to each fixed finding's heading line. A fixed finding SHALL never be done again. A Question SHALL stay open and go to the closing report, including inside `/sai-deep-review`, whose hand-over carries no answers to Questions. A finding the coordinator judges mistaken, or whose fix contradicts the plan, SHALL stay open with a deviation that says why, and a fix that would change the What or Why of `proposal.md` SHALL be force majeure.

#### Scenario: An open finding is fixed in its own step

- **WHEN** every task is checked and `review.md` holds an open fixable finding that no test pins
- **THEN** the coordinator runs a step whose RED test fails by assertion on the current code, GREEN fixes it, and the step's commit holds the fix and the finding's ` (FIXED)` mark

#### Scenario: A finding no test can pin

- **WHEN** an open fixable finding concerns wording or documentation
- **THEN** the step goes to GREEN directly and records no deviation for skipping RED

#### Scenario: A finding whose fix touches only plan artifacts

- **WHEN** an open fixable finding's fix touches only `proposal.md`, `specs/`, `design.md`, or `tasks.md`
- **THEN** the coordinator applies it in the finding's step with no GREEN dispatch, and the commit holds the fix and the finding's ` (FIXED)` mark

#### Scenario: A fixed finding is skipped

- **WHEN** a finding's heading line already carries the fixed mark
- **THEN** the coordinator runs no step for it

#### Scenario: An excluded finding is skipped

- **WHEN** a finding's heading line carries ` (EXCLUDED: <reason>)`, including a mark the user wrote by hand
- **THEN** the coordinator runs no step for it, writes no mark on it, and does not report it as pending or as an obstacle

#### Scenario: A reopened finding is fixed

- **WHEN** the user removed the excluded mark from a finding's heading before the run
- **THEN** the coordinator treats the finding as open, fixes it in a step, and appends ` (FIXED)` in that step's commit

#### Scenario: A Question stays open

- **WHEN** an audit report holds a Question the user has not answered
- **THEN** the coordinator runs no step for it, leaves it without a fixed mark, and lists it in the closing report

#### Scenario: A handed-over Question stays open

- **WHEN** `/sai-deep-review` hands over a report that holds a Question
- **THEN** the coordinator runs no step for it, writes no mark on it, and lists it as open in the closing report

### Requirement: Per-step test selection through codegraph

For a step with tests, the coordinator SHALL run the step's own `**Test Command**` plus the selection: the test files that `codegraph affected` reports for the files the step has changed so far, computed by `sai/tools/test-select.js select --change {name}`, which the coordinator runs itself over a JSON list of those files written to the run directory. On `verdict: selected` the coordinator SHALL build one command line per group of `groups` from that group's `command` and `scoping_idiom` over its `tests` and hand them to the executor with the step's own command, prefixing `cd <dir> && ` for a group whose `dir` is not `.`; an empty selection SHALL run the step's own command alone, and a group whose `scoping_idiom` is `null` SHALL run its `command` once with the reason `no scoping idiom`. A group SHALL never yield an unrunnable line, because a package group whose resolved `command` is `null` carries the root group's `command`, run from the package directory. On `verdict: full` it SHALL run the step's own command and the project's full unit and integration suites and keep the `reason` for the closing report. A step run SHALL NOT bypass a runner cache. A selected test that `tasks.md` lists under a later step's `**Tests**` and stays red SHALL NOT fail the step. The selection SHALL be computed again after each fix round of the step review. A step with a closure criterion and no tests SHALL run no tests. Each run of a step's tests SHALL append one line to `selection.md` in the run directory naming the step and either `selected` with the number of tests or `full` with its reason.

#### Scenario: The selection runs with the step's own tests

- **WHEN** GREEN finishes a step and `test-select.js select` answers `selected` with a list of test files
- **THEN** the coordinator runs the step's `**Test Command**` plus one command line per group built from that group's command and scoping idiom over its files, and records `selected` with their number in `selection.md`

#### Scenario: A later step's plan test enters the selection

- **WHEN** a selected test is a plan test that `tasks.md` lists under a later step and it stays red
- **THEN** the step still closes when its own tests pass

#### Scenario: The selection cannot be trusted

- **WHEN** `test-select.js select` answers `full` with a reason
- **THEN** the coordinator runs the step's `**Test Command**` and the full unit and integration suites, and keeps the reason for the closing report

#### Scenario: A fix round recomputes the selection

- **WHEN** a step review fix round changes another file
- **THEN** the coordinator computes the selection again over every file the step has changed so far before running the step's tests

#### Scenario: A closure-criterion step runs no tests

- **WHEN** a step carries a closure criterion and no tests
- **THEN** the coordinator runs no tests for it and its regressions surface in the Close suites

#### Scenario: A package group runs from its own directory

- **WHEN** a step's selection holds a test in a workspace package whose `dir` is not `.`
- **THEN** the line for that group carries the `cd <dir> && ` prefix, the group's test paths are relative to the package, and the step run adds no cache-bypass option

### Requirement: Test selection tool

`sai/tools/test-select.js select --input-file <path> [--change <name>] [--timeout-ms <n>] --cwd <project-root>` SHALL read a JSON list of changed files, leave out paths under `openspec/`, and print one JSON object with `verdict` (`selected` or `full`), `tests`, `groups`, and `reason` (null on `selected`). `tests` SHALL keep its flat, deduplicated and sorted shape, and `groups` SHALL group the same tests by the workspace package that holds them: one entry per package with its `dir`, its own `command`, `scoping_idiom`, and `cache_bypass`, and its `tests` relative to that directory; a package SHALL be the nearest ancestor directory with a `package.json` that the root workspace declaration lists, tests outside every package SHALL form the root group with `dir: "."` and the root command, a project with no workspace declaration SHALL yield that one root group, and `--change` SHALL make the root group carry the command answer the run resolved with that change. It SHALL use only the public codegraph CLI and SHALL never open `.codegraph/codegraph.db`: `codegraph sync`, then `codegraph status --json`, then `codegraph files --json`, each with a timeout of 60000 ms unless `--timeout-ms` says otherwise, then one `codegraph affected --json --stdin --depth 2` call per changed file, with that file alone on stdin so the command line carries only fixed arguments. The depth SHALL be the fixed value 2, with no setting, option, or environment variable that changes it. The per-file calls SHALL run concurrently, at most 4 at a time, under one shared `--timeout-ms` deadline for the whole set, and the order in which they finish SHALL change neither the verdict nor the test list. A changed file SHALL be a test file when its own call lists it in `affectedTests`; every other changed file, fixtures, mocks, and configuration included, SHALL count as code. It SHALL answer `full` with the reason `no-binary` when `codegraph` is not on the path, `no-index` when `.codegraph/` is missing or uninitialized, `sync-failed` when the sync fails, `stale-index` when the status reports pending changes or, when the status carries an `index` block, when `index.reindexRecommended` is true, `index.builtWithExtractionVersion` differs from `index.currentExtractionVersion`, `index.state` is anything other than `"complete"`, `index.filesNeedingReindex` is above 0, or `rebuildInProgress` is true, `unindexed-file` with the files in `files` when a changed file is not in the index, `codegraph-error` when a call fails, `timeout` when a call exceeds its timeout or the per-file calls exceed the shared deadline, `invalid-output` when a call prints JSON the tool cannot read, and `no-dependents` with the files in `files` when the call of a changed file that is not a test file reports `totalDependentsTraversed: 0`. These reasons SHALL be checked in that order, so `no-dependents` is answered only when no earlier reason applies. Without a `full` reason, `selected` SHALL list the union, deduplicated and sorted, of the `affectedTests` of every per-file call. The tool SHALL compute the change base through `sai/tools/change-base.js`, the one computation it shares with `sai/tools/scenario-coverage.js`. Exit 0 SHALL be any verdict except `refused` and `failed`, which exit 1; exit 2 SHALL be a usage or I/O error.

#### Scenario: Affected tests are selected

- **WHEN** codegraph is installed, its index is in sync, every changed file is indexed, and every changed non-test file has dependents
- **THEN** `select` prints `verdict: selected` with the deduplicated, sorted union of the test files that the per-file `codegraph affected` calls report

#### Scenario: A changed file is not indexed

- **WHEN** a changed file such as a Markdown or JSON file is absent from `codegraph files --json`
- **THEN** `select` prints `verdict: full` with the reason `unindexed-file` and lists that file in `files`

#### Scenario: The index stays stale after the sync

- **WHEN** `codegraph status --json` reports pending changes after `codegraph sync`
- **THEN** `select` prints `verdict: full` with the reason `stale-index`

#### Scenario: Codegraph is missing

- **WHEN** no `codegraph` binary is on the path or the project has no `.codegraph/` directory
- **THEN** `select` prints `verdict: full` with the reason `no-binary` or `no-index`

#### Scenario: Plan artifacts are left out

- **WHEN** the changed-file list holds paths under `openspec/`
- **THEN** `select` ignores them, and a list made only of such paths is `selected` with no tests

#### Scenario: Every affected call uses depth 2

- **WHEN** `select` queries the affected tests of the changed files
- **THEN** each `codegraph affected` call carries `--depth 2` and a single file on stdin

#### Scenario: An index built by an older extractor is stale

- **WHEN** `codegraph status --json` reports no pending changes but its `index` block shows `reindexRecommended: true`, a `builtWithExtractionVersion` different from `currentExtractionVersion`, a `state` other than `"complete"`, `filesNeedingReindex` above 0, or `rebuildInProgress` is true
- **THEN** `select` prints `verdict: full` with the reason `stale-index`

#### Scenario: A status without an index block

- **WHEN** `codegraph status --json` carries no `index` block and reports no pending changes
- **THEN** `select` does not answer `stale-index` for that reason and goes on with the selection

#### Scenario: A changed code file has no dependents

- **WHEN** the single-file `affected` call of a changed file that is not a test file reports `totalDependentsTraversed: 0`
- **THEN** `select` prints `verdict: full` with the reason `no-dependents` and lists exactly the files without dependents in `files`

#### Scenario: A changed test file without dependents

- **WHEN** a changed file is listed in the `affectedTests` of its own call and reports no dependents
- **THEN** it does not trigger `no-dependents`

#### Scenario: The finishing order of the calls does not matter

- **WHEN** the per-file `affected` calls finish in a different order from one run to another
- **THEN** `select` prints the same verdict and the same test list

#### Scenario: The per-file calls exceed the shared deadline

- **WHEN** the per-file `affected` calls of one run are still running when `--timeout-ms` expires
- **THEN** the calls still running are ended and `select` prints `verdict: full` with the reason `timeout`

#### Scenario: The flat list keeps its shape beside the groups

- **WHEN** `select` prints a selection whose tests span two workspace packages
- **THEN** `tests` holds the same flat list as before, and `groups` holds one entry per package with the same tests relative to each package directory

### Requirement: Base check swap and restore

`sai/tools/test-select.js swap --record <path> --dirty-baseline <path> [--parent-branch <branch>] --cwd <project-root>` SHALL write a record of the paths the change touched between the change base and `HEAD` before it changes anything, then SHALL restore the modified and deleted paths to their change-base version in the working tree and remove the added ones, never touching the git index or a dirty-baseline path. It SHALL refuse with `verdict: refused` when a changed path is in the dirty baseline (`dirty-baseline-overlap`), when a changed path holds uncommitted work (`uncommitted-changes`), or when an earlier record has not been restored (`record-exists`). `restore --record <path> --cwd <project-root>` SHALL bring every recorded path back to `HEAD`, SHALL be idempotent, and SHALL print `restored`, `clean` when nothing differed, or `failed` with the paths that still differ.

#### Scenario: The change's files go back to the base and return

- **WHEN** `swap` runs on a branch whose committed change modified, added, and deleted files
- **THEN** the working tree holds the change-base version of the modified and deleted files, the added files are gone, the index is unchanged, and a later `restore` brings every path back to `HEAD`

#### Scenario: A dirty-baseline path blocks the swap

- **WHEN** a path the change touched is listed in the dirty baseline
- **THEN** `swap` prints `verdict: refused` with the reason `dirty-baseline-overlap` and changes no file

#### Scenario: Restore after nothing changed

- **WHEN** `restore` runs on a record whose paths already match `HEAD`
- **THEN** it prints `verdict: clean`

### Requirement: A step with a closure criterion closes with a Verified field

The `/sai-3-implement` coordinator SHALL write a `**Verified**` field directly after the `**Closure criterion**` of every step it closes with that criterion, holding the observed result, or `not checked — <reason>` when the environment cannot check it, and SHALL carry the field in the step's commit so the reviewer reads it in `tasks.md`.

#### Scenario: The observed result is recorded

- **WHEN** the coordinator closes a step and its criterion holds
- **THEN** `tasks.md` holds `**Verified**` right after `**Closure criterion**` with the observed result, and the step's commit carries it

#### Scenario: The environment cannot check the criterion

- **WHEN** a criterion cannot be checked in the environment, for example because no browser or running application is available
- **THEN** the coordinator closes the step with `**Verified**: not checked — <reason>`, the closing report lists it as pending, and the reviewer sees it in `tasks.md`

#### Scenario: A resumed run keeps an earlier Verified field

- **WHEN** a run resumes and a step already committed carries `**Verified**`
- **THEN** the coordinator does not verify that step again and leaves the field as it is

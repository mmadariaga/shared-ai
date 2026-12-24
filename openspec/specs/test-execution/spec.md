# test-execution Specification

## Purpose

TBD - created by archiving change unify-test-execution-policy. Update Purpose after archive.

## Requirements

### Requirement: One shared test-execution policy

The SAI commands that run project tests (`/sai-3-implement`, and through it `/sai-build` and `/sai-deep-review`, Direct Build on the explore route and `/sai-direct-build`, and `/sai-merge`) SHALL load `sai/policies/test-execution.md` and follow it for every run and classification of project tests, keeping in their own cards only the scope of each run and their fix loop. `/sai-merge` SHALL run its tests through its merge worker, which loads the policy. `/sai-4-review`, the security, performance, and accessibility audits, `/sai-commit`, `/sai-archive`, `/sai-backfill`, `/to-pr`, and the `--no-specs` POC lane SHALL keep running no project tests under this policy. No SAI command SHALL run an end-to-end suite or gate on a CI result.

#### Scenario: A test-running command loads the policy

- **WHEN** the implement coordinator or the Direct Build coordinator starts a run, or the merge worker runs a verification of conflicted or corrected files
- **THEN** it fetches `sai/policies/test-execution.md` and runs and classifies project tests only as that policy says

#### Scenario: A command outside the policy runs no project tests

- **WHEN** `/sai-4-review`, an audit, `/sai-commit`, `/sai-archive`, `/sai-backfill`, `/to-pr`, or the POC lane runs
- **THEN** it runs no project tests under the test-execution policy and its test behavior is unchanged

### Requirement: Shared test-command resolver

`sai/tools/test-select.js` SHALL provide a `command` subcommand that resolves the project's test command and its scoping idiom and prints `verdict` (`found`, `none`, or `ambiguous`), `command`, `scoping_idiom`, `cache_bypass`, `source`, `candidates` when the verdict is `ambiguous`, and `build_command`. `cache_bypass` SHALL name the option that skips a runner's own cache: `--force` when the command, or the `package.json` test script it runs, invokes `turbo`, `--skip-nx-cache` when it invokes `nx`, and `null` otherwise. `build_command` SHALL be the whole-solution compile line, resolved from the same project markers, or `null` when the project has no build step. It SHALL read the sources in this order: the `**Test Command**` of `## Implementation Context` in the change's `tasks.md` (when `--change` names a change that has one), the `## Test Command` of `SAI_LEARNINGS.md`, `AGENTS.md`, `README.md`, and then the project markers. A source level that names several different commands, none of which is clearly the general one, SHALL yield `ambiguous`. The sentinel `None — no test runner in this project`, or no source and no marker, SHALL yield `none`. A `null` scoping idiom SHALL mean the command takes no list of test files. The coordinators SHALL resolve the command once at the start of the run and reuse the answer for every run of the tests.

#### Scenario: The command comes from the first source that names one

- **WHEN** `tasks.md` has no `**Test Command**` and `AGENTS.md` names one test command
- **THEN** `command` prints `verdict` `found`, that command, its scoping idiom, and `AGENTS.md` as the source

#### Scenario: Several commands at one level are ambiguous

- **WHEN** one source level names two different test commands and neither is a prefix of the other
- **THEN** `command` prints `verdict` `ambiguous` with both in `candidates`

#### Scenario: A project with no test runner

- **WHEN** no source names a test command and no project marker exists
- **THEN** `command` prints `verdict` `none`

#### Scenario: A runner with its own cache reports its bypass option

- **WHEN** the resolved command, or the `package.json` test script it runs, invokes turbo
- **THEN** `command` prints `cache_bypass` `--force`, and it prints `--skip-nx-cache` for nx and `null` for a runner without its own cache

#### Scenario: The compile command comes from the project markers

- **WHEN** the project's `package.json` has a `build` script under a known package manager
- **THEN** `command` prints `build_command` as that manager's build run, and prints `build_command` `null` when no build script or .NET marker exists

### Requirement: Project markers belong to the shared resolver

The marker detection that `merge.js` used to run SHALL live in `test-select.js command`, as its last source. It SHALL keep recognizing .NET projects: every `*.sln` file at the project root or one level below it, outside dot-directories, and, only when no such solution exists, every `*.csproj` file at the project root. Exactly one .NET candidate SHALL resolve to `dotnet test <candidate>`; several candidates SHALL yield `ambiguous` with the candidates listed.

#### Scenario: Single solution resolves to dotnet test

- **WHEN** no document source names a test command and the only marker is one `*.sln` file at the root
- **THEN** `command` prints `verdict` `found` with `dotnet test` and that solution's path

#### Scenario: Several solutions are ambiguous

- **WHEN** no document source names a test command and two `*.sln` candidates exist
- **THEN** `command` prints `verdict` `ambiguous` with both `dotnet test` candidates

### Requirement: Indicated and related tests per run

Each run of the tests SHALL execute the indicated tests of the run plus the tests that `test-select.js select` reports for the files changed in that run's scope; in the implement segment a test that valid current execution proof of a worker already covers (`sai/tools/plan-proof.js`) SHALL not run again, and a failed proven check SHALL stay a failure. The test command SHALL be resolved once, before the run's first test run, and a run that spans segments SHALL keep the answer for its final verification, and the run SHALL be handed over as one exact command line per group of the selection, built from that group's `command`, its `scoping_idiom`, and the group's `tests`, and run from the group's `dir`, with a `cd <dir> && ` prefix when the runner starts at the project root, never as a generic goal such as "run the project's full test suite". A group whose `scoping_idiom` is `null` SHALL run its `command` once with the reason `no scoping idiom` only in the final verification; in a step it SHALL compile and report. The run SHALL fail when any line fails. When `select` answers `full`, the verdict and its reason are unchanged and the policy decides what the run executes: inside a build the degraded set of the `full` selection runs and no full suite runs before the final verification, as § Degraded set of an untrusted selection requires. When the selection is `selected` with an empty list and the run has no indicated tests, no test SHALL run, and the closing report SHALL state that no test is related to the changes, without an obstacle.

#### Scenario: A trustworthy selection runs only the selected tests

- **WHEN** `select` answers `selected` with two test files in two groups for a run with one indicated test file
- **THEN** the run executes one command line per group over the group's files, and the indicated file joins the line of the group that holds it

#### Scenario: An untrusted selection falls back to the full suite once

- **WHEN** `select` answers `full` with reason `stale-index` during a build step
- **THEN** that step runs the degraded set, reports the unresolved files and the reason, and runs no full suite; the full suite runs once in the final verification of the command

#### Scenario: Nothing related and nothing indicated

- **WHEN** a run has no indicated tests and `select` answers `selected` with an empty list
- **THEN** no test runs and the closing report says that no test is related to the changes

#### Scenario: A group outside the root runs in its own directory

- **WHEN** a group of the selection carries a `dir` other than `.`
- **THEN** its line starts in that directory, as a `cd <dir> && ` prefix when the runner starts at the project root, and its test paths are relative to it

### Requirement: Selection ignores file types outside the graph

`test-select.js select` SHALL derive the indexed file types from the extensions present in `codegraph files --json`. A changed file whose extension is not an indexed type (documentation, configuration, assets) SHALL stay out of the selection and SHALL NOT cause `unindexed-file`; only a changed file of an indexed type that the listing lacks SHALL cause `full` with reason `unindexed-file`.

#### Scenario: A documentation file does not force the full suite

- **WHEN** a run changed only a Markdown file and the index holds no Markdown file
- **THEN** `select` answers `selected` with an empty list, not `full`

#### Scenario: An unindexed source file forces the full suite

- **WHEN** a run changed a `.js` file that `codegraph files --json` does not list while other `.js` files are listed
- **THEN** `select` answers `full` with reason `unindexed-file`

### Requirement: Lazy classification of failing tests

A failing test SHALL be classified lazily: first rerun once at the current state, where a pass makes it flaky (reported, never blocking); then, if it still fails, run at the classification base through `test-select.js swap` and `restore`, reading the verdict of `restore` before anything else happens. A test that also fails at the base SHALL be pre-existing (reported, never blocking). A test that passes at the base, does not exist there, or cannot run there SHALL be new and SHALL enter the fix loop of its command. When `swap` answers `refused` or a tool error, the failures SHALL count as new. When `restore` answers `failed`, the run SHALL block: nothing is edited, staged, or committed while base files are in the working tree. Each command SHALL record its dirty git state (`git status --porcelain`) before it starts, so `swap` never touches work outside the run. `/sai-merge` SHALL skip the base comparison entirely, treating persistent failures as new only for correction and reporting results without attributing origin.

#### Scenario: A flaky test never blocks

- **WHEN** a failing test passes on its rerun at the current state
- **THEN** it is reported as flaky and does not enter the fix loop

#### Scenario: A pre-existing failure never blocks

- **WHEN** a test fails again and also fails after `swap` to the classification base
- **THEN** it is reported as pre-existing and does not enter the fix loop

#### Scenario: A failed restore blocks the run

- **WHEN** `restore` answers `failed`
- **THEN** the run edits, stages, and commits nothing and recovers under its obstacle rules

#### Scenario: Merge never classifies at the pre-launch HEAD

- **WHEN** `/sai-merge` verifies the final tree and a test fails again on its rerun
- **THEN** the test enters one correction round and is reported without inferring origin or swapping to the pre-launch `HEAD`

### Requirement: Swap against an explicit base

`test-select.js swap` SHALL accept `--base <sha>` as the classification base, exclusive with `--parent-branch`, and `--paths-file <path>` (a JSON list of the uncommitted repository paths the run changed), which requires `--base`. With `--paths-file`, `swap` SHALL copy those paths aside and `restore` SHALL write the copies back. A path of the dirty git state that overlaps the run's paths SHALL make `swap` answer `refused`. A run-owned `restore` SHALL verify the recorded swap state, safe paths, snapshot copies or HEAD as applicable, treat an already `restored` record as `clean` without rewriting files, and refuse an unverifiable record without writing.

#### Scenario: Both base options are a usage error

- **WHEN** `swap` receives both `--parent-branch` and `--base`
- **THEN** it exits with a usage error and changes nothing

#### Scenario: Uncommitted run files are restored from their copies

- **WHEN** `swap --base <sha> --paths-file <file>` swapped uncommitted paths and `restore` runs
- **THEN** `restore` writes the saved copies back and answers `restored`

### Requirement: Test-command obstacle

Except for `/sai-merge`, an ambiguous command or runner that fails before running tests SHALL be the `test-command` obstacle with three different attempts before escalation. No command SHALL claim tests ran when unavailable. A missing suite SHALL be reported without blocking. `/sai-merge` SHALL finalize without asking in all three cases and report the reason.

#### Scenario: A broken runner escalates after three attempts

- **WHEN** a command other than `/sai-merge` cannot start tests in three different attempts
- **THEN** it escalates `test-command` with stop options

#### Scenario: No test suite is not an obstacle

- **WHEN** the resolver answers `none`
- **THEN** the command reports that the project has no test suite and continues

#### Scenario: Merge has no runnable test command

- **WHEN** the command is ambiguous or cannot run
- **THEN** `/sai-merge` finalizes without asking and reports verification unavailable with the cause

### Requirement: Test runs in the closing report

The closing report of each test-running command SHALL list every test run with its selection result (`selected N` or `full <reason>`), the flaky tests, and the pre-existing failures, and SHALL state the result of the final verification's full suite, or why no full suite ran: the tree-hash skip, no production file changed, or no test suite.

#### Scenario: The report names each run's selection

- **WHEN** a run closes after one selected run and one full-suite fallback
- **THEN** its closing report lists `selected N` and `full <reason>` for those runs and states the final verification result of the full suite

### Requirement: Workspace package groups in the selection

`sai/tools/test-select.js select` SHALL print `groups` beside `verdict`, `tests`, and `reason`, and SHALL keep the flat `tests` list in its current shape, so no existing consumer loses data. `groups` SHALL hold one entry per workspace package that holds selected tests, with the package `dir`, that package's own `command`, `scoping_idiom`, and `cache_bypass`, and its `tests` relative to that directory, ordered by `dir` and then by path. A package SHALL be the nearest ancestor directory of a selected test that holds a `package.json` the root workspace declaration lists — the `packages` list of `pnpm-workspace.yaml`, or the `workspaces` field of the root `package.json` — and that package's command SHALL resolve from its own `package.json` as the root resolver does, its scoping idiom and its cache bypass included, with the root package manager as the fallback. A `!` entry of the declaration SHALL exclude the directories it matches. Tests outside every package, and every test of a project with no workspace declaration, SHALL form the root group with `dir: "."`, the root command, and paths relative to the project root, so such a project behaves as before. `select` SHALL accept `--change <name>`, and the root group SHALL carry the command answer the run resolved with that change. A package group whose resolved `command` is `null` SHALL carry the root group's `command` and `cache_bypass` with a `null` idiom, so a group never yields an unrunnable line unless the whole project resolved `none`.

#### Scenario: Selected tests span two packages and the root

- **WHEN** three selected tests live in `packages/a`, `packages/b`, and the project root, and the root declaration lists `packages/*`
- **THEN** `select` prints the flat `tests` list unchanged and three `groups` entries, one per package directory plus the root group with `dir: "."`, each carrying its own command and its tests relative to its directory

#### Scenario: A project with no workspace declaration yields one root group

- **WHEN** the project has neither a `pnpm-workspace.yaml` nor a `workspaces` field in its root `package.json`
- **THEN** `select` prints one group with `dir: "."`, the root command, and every selected test path relative to the project root

#### Scenario: A package that resolves no command carries the root command

- **WHEN** a listed package has no test script and no recognised project marker
- **THEN** its group carries the root group's `command` and `cache_bypass` with a `null` idiom, and that group runs no test in a step: its command runs once with the reason `no scoping idiom` only in the final verification

#### Scenario: A package with an ambiguous command names its candidates

- **WHEN** a listed package's own test command resolves `ambiguous`, such as a test script under a package manager the tool does not know
- **THEN** its group carries the root group's `command` and `cache_bypass` with a `null` idiom, adds the package's `candidates` and `reason`, and the run's report names that package with its candidates

### Requirement: Close-only runner cache bypass

Only the full-suite line of the final verification SHALL bypass a runner cache. On that line every command line for a group whose `cache_bypass` is set SHALL carry that option, and so SHALL the full-suite line of a `full` selection when the resolver's `command` answer carries one, passed where the runner receives it: after `--` when the command is an npm script (`npm test -- --force`), and appended to the line otherwise (`turbo run test --force`). No other run of the tests SHALL bypass a runner cache: a step run, Direct Build's suite gate, `/sai-merge` verification, and the `/sai-build` expert agent check keep the current command.

#### Scenario: The Close line for a turbo group carries its bypass option

- **WHEN** the final verification's full suite runs a group whose resolved command runs through turbo with `cache_bypass` `--force`
- **THEN** that group's full-suite line carries `--force`, and every other group's line is unchanged

#### Scenario: The Close full-suite line carries the resolver's bypass option

- **WHEN** the final verification's selection answers `full` and the resolver's `command` answer carries `cache_bypass` `--force`
- **THEN** the full-suite line of the final verification carries `--force`, passed where the runner receives it

#### Scenario: An npm script receives the option after the separator

- **WHEN** the full-suite line of a turbo group is the npm script `npm test`
- **THEN** the option is passed after `--`, as `npm test -- --force`

#### Scenario: A step run keeps the current command

- **WHEN** a `/sai-3-implement` step, Direct Build's suite gate, or `/sai-merge` verification runs tests for a group whose `cache_bypass` is set
- **THEN** its command line carries no cache-bypass option

### Requirement: Degraded set of an untrusted selection in a build

Inside a build, an untrusted selection SHALL run the degraded set and SHALL NOT run the full suite before the final verification. The degraded set SHALL be the indicated tests, the regression guards, the compile line of `build_command` when it is not `null`, and the `tests` and `groups` of the selection. A `null` build command SHALL be skipped with a note and SHALL NOT be an error. The run SHALL report the unresolved `files` and the `reason` of the selection.

#### Scenario: An untrusted selection runs the degraded set

- **WHEN** a build step's selection answers `full` with reason `no-dependents` and names unresolved files
- **THEN** the step runs the degraded set, reports the unresolved files and the reason, and runs no full suite

#### Scenario: A project without a build step skips the compile

- **WHEN** the resolver's `build_command` is `null`
- **THEN** the degraded set runs without a compile line and the run records a note, not an error

### Requirement: Final verification runs the full suite once

The final verification of `/sai-build` SHALL run the full suite once on the final tree, even when every earlier selection was trusted. Direct Build SHALL run the full suite once at its Step 6d on the final tree. `/sai-merge` SHALL run the full suite once on the final tree only when a conflicted file is production code or a build or dependency file. Each of these SHALL skip the full suite only when the effective inputs equal those of an earlier green full-suite run of the same run, dirty contents included: `/sai-build` SHALL compare the `plan-git.js snapshot` token of its candidate with the token it recorded after the green run, and every other caller SHALL require its recorded tree unchanged with no unstaged or untracked change. A `HEAD` tree alone SHALL NOT establish reuse. A failing test of the final verification SHALL be classified as flaky, pre-existing, or new, and only new failures SHALL enter the correction rounds; each round SHALL rerun the failed tests plus the tests related to the files the correction changed, and SHALL NOT repeat the full suite. For `/sai-merge`, the classification SHALL be the rerun alone, with no swap to the pre-launch `HEAD` (§ Lazy classification of failing tests), and the full-suite tree recorded for the skip rule SHALL be the `full_suite_tree` of its `merge-run@2` state. `/sai-deep-review` SHALL run the full suite in its final verification only when the run changed a production file. A project with no test suite SHALL run no test in the final verification.

#### Scenario: The final verification runs the full suite on the final tree

- **WHEN** `/sai-build` reaches its final verification with a tree that differs from every earlier green full-suite run
- **THEN** the full suite runs once, and a correction round reruns only the failed and related tests

#### Scenario: A resumed build skips a green final verification

- **WHEN** a resumed `/sai-build` reaches its final verification with the same snapshot token as an earlier green full-suite run of the same run
- **THEN** the full suite does not run again

#### Scenario: A changed pre-existing dirty file reruns the suite

- **WHEN** only the contents of a pre-existing dirty file changed after a green full-suite run, with `HEAD` and `git status` unchanged
- **THEN** the snapshot token differs and the full suite runs again

#### Scenario: A deep review without production changes runs no full suite

- **WHEN** `/sai-deep-review` reaches its final verification after a fix and expert stage that changed no production file
- **THEN** no full suite runs and the closing report states that no production file changed

#### Scenario: A merge full suite is recorded by its tree

- **WHEN** `/sai-merge` finds a production conflict and the final tree equals the `full_suite_tree` of its `merge-run@2` state
- **THEN** the full suite does not run again and the closing report states the tree-hash skip

### Requirement: Executor run output contract

Every run of a command line SHALL return, per line, its exit code, its summary line (passed, failed, skipped, duration) or an explicit statement that the summary is missing, and its failing tests. A run whose process was killed, whose output was truncated, or whose runner prints no summary SHALL state that the summary is missing and give the exit code, and SHALL NOT invent counts.

#### Scenario: A run without a summary line reports it missing

- **WHEN** a test run's process is killed before its runner prints a summary
- **THEN** its report states that the summary is missing, gives the exit code, and reports no counts

### Requirement: Main-agent test runs return a short result and keep the full log outside the repository

Every test command line that the main agent runs SHALL use the short-result option of `sai/tools/run-logged.js`, with its full output written to a log outside the repository. The short result SHALL carry the exit code, the summary line, the log path, and a bounded tail; on failure it SHALL also name the failing tests found in the full log. A missing summary SHALL be marked missing, with the exit code and the log path, and SHALL NOT be replaced by an invented figure. Command order, conditional execution, and the original exit status used for verification SHALL stay unchanged. Test runs that subagents execute SHALL stay as they are.

#### Scenario: A passing run returns a short result
- **WHEN** the main agent runs a test command line that passes
- **THEN** the result carries the exit code, the summary line, and the log path, and not the full output

#### Scenario: A failing run names its failing tests from the full log
- **WHEN** a test command line fails and its runner prints failing test names
- **THEN** the result names those tests, read from the full log, even when they precede the bounded tail

#### Scenario: An interrupted run reports a missing summary
- **WHEN** the process is interrupted or prints no summary
- **THEN** the result says the summary is missing and gives the exit code and the log path, with no invented figure

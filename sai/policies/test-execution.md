# Test execution

The single source for how an SAI command chooses, runs, and classifies project tests. The implement segment (used by `/sai-build` and `/sai-deep-review`), the `/sai-build` expert review checkpoint, Direct Build (the explore route and `/sai-direct-build`), and `/sai-merge` load it and keep only their own scope and their fix loop. The goal is a verified change at the lowest cost: a run executes the tests the work indicates and the tests related to the files it changed, and a build runs the full suite once, in the final verification of its command, on the final tree.

Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

The review segment, the audits, `/sai-commit`, `/sai-archive`, `/sai-backfill`, `/to-pr`, and the `--no-specs` POC lane run no project tests under this policy and keep their behavior. End-to-end suites are never run by an SAI command, and no SAI command gates on a CI result.

## Terms

- **Indicated tests**: the tests the work itself names: a step's or the plan's `**Tests**` in the implement segment, and the test files the implementer created or modified in Direct Build.
- **Related tests**: the test files `test-select.js select` reports for the files a run changed.
- **Scoping idiom**: the way the test command takes a list of test files (a path argument, a filter, or a pattern).
- **Full suite**: every unit and integration suite of the project.
- **Final verification**: the single full-suite run at the end of a command, on the final tree (§ Final verification).
- **Untrusted selection**: a `test-select.js select` result with `verdict: full`, whatever its `reason`.
- **Degraded set**: the indicated tests, the regression guards, the whole-solution compile (`build_command`), and the related tests of the files the selection resolved.
- **Production file**: a file the run changed other than a test, documentation, an ADR or DDR record, a review or audit report, or a file under `openspec/`.
- **Classification base**: the revision a failing test is checked against, named by the command card.
- **Dirty git state**: the uncommitted paths present before the run started (`git status --porcelain`), which the run never owns.

## Resolve the command once

Run `node <tool-path> command [--change <name>] --cwd <project root>` (`test-select.js`, resolved per `tool-resolution.md`; pass `--change` when `openspec/changes/<name>/tasks.md` exists) once, at the start of the run, and use its answer for every run of the tests. It reads the sources in this order: the `**Test Command**` of `## Implementation Context` in `tasks.md`, the `## Test Command` of `SAI_LEARNINGS.md`, `AGENTS.md`, `README.md`, and then the project markers. It prints `verdict`, `command`, `scoping_idiom`, `cache_bypass`, `source`, `candidates` when ambiguous, and `build_command`. `cache_bypass` names the option that skips a runner cache: `--force` when the command or the `package.json` script it runs invokes turbo, `--skip-nx-cache` when it invokes nx, and `null` otherwise. `build_command` is the whole-solution compile line: the `build` script of `package.json` run through its package manager, or the one .NET solution or project to build; `null` means the project has no build step (E6).

- `found`: `command` is the runnable command line, never one with a placeholder (a source that names only the parameterised form gives it without the placeholder arguments and the flags that take them, kept only when what remains is still a test invocation), and `scoping_idiom` says how it takes a list of test files (a parameterised form such as `dotnet test App.sln --filter FullyQualifiedName~<TestName>`, or a note). A `null` idiom means the command takes no list: its steps compile and report only, and its full suite runs in the final verification (E5).
- `ambiguous`: several sources at one level name different commands and none is clearly the general one, a source gives only a parameterised form with no runnable command in it, or a `package.json` test script runs under a package manager the tool does not know. It is the obstacle `test-command`.
- `none`: the project has no test suite (no source and no marker, or the `None — no test runner in this project` sentinel). Report it, run no tests, and continue. Direct Build keeps its literal `> Suite gate: skipped — no test suite found`.

## Select

Compute the test set of each run as the indicated tests plus the related tests of the files changed in that run's scope; the command card names the scope. Write the changed paths as a JSON list to a file in the run directory and run `node <tool-path> select --input-file <file> --base <sha> --cwd <project root>`, where `--base` is the revision before the run's changes, which the command card names; pass `--change <name>` when the run resolved its command with one (the implement segment does), so the root group carries that same answer. It prints `verdict`, `tests`, `groups`, and `reason`. `tests` is the flat list as before; `groups` holds one entry per workspace package that holds selected tests — the package `dir`, its own `command`, `scoping_idiom`, and `cache_bypass`, and its `tests` relative to that directory. A package is the nearest ancestor directory with a `package.json` that the root workspace declaration (`pnpm-workspace.yaml`, or `workspaces` in the root `package.json`) lists; tests outside every package, and every test of a project with no workspace declaration, form the root group with `dir: "."` and the root command, so such a project behaves as before. A group that carries `candidates` and `reason` belongs to a package whose own test command is ambiguous: it runs with the root command it carries, and the run's report names that package with its candidates. The tool leaves plan artifacts under `openspec/` out, and files of a type that `codegraph` does not index (documentation, configuration, assets) never cause a fallback; only a file of an indexed type that exists in the working tree and is missing from the index does. A file the run deleted is gone from the index after the sync, so its tests come from the graph of `--base`: the tool writes the project's files at that revision to a private temporary directory (never a worktree, and with no smudge filter: the project's working tree, git index, and refs stay untouched, and no Git LFS object is fetched), indexes it there, asks which tests depended on each deleted file, keeps those that still exist, and removes the directory. A deleted file the base does not hold was created inside the run and is left out.

- `selected`: run the indicated tests together with `tests`. When the list is empty and the work has no indicated tests, no test runs: the closing report says that no test is related to the changes, and this is not an obstacle.
- `full`: the selection is an untrusted selection, and `reason` says why (`no-binary`, `no-index`, `sync-failed`, `stale-index`, `unindexed-file`, `no-dependents` (here or at the base), or `deleted-file` (a deletion and no `--base`), each with the files it names in `files`, `base-index-failed` (the base could not be written or indexed), `codegraph-error`, `timeout` (the calls, or the base's export and index, ran out of time), or `invalid-output`). Its `tests` and `groups` still hold the related tests of the files that resolved, so the degraded set is known. The verdict and its `reason` do not change: the policy decides what the run executes (§ Run, E4). The next run computes the selection again.

Append one line per run to `selection.md` in the run directory: the run (step, gate round, or verification), `selected N` or `full <reason>`, and the command line.

## Run

Build one exact command line per group of the selection from that group's `command`, `scoping_idiom`, and `tests`, and run it from the group's `dir` (`"."` is the project root); hand every line to whoever runs it (the budget executor, or `merge.js verify` with one `--command` per line in `/sai-merge`). A run of a group whose `dir` is not `.` starts in that directory: when the runner starts at the project root (the budget executor, or `merge.js verify`), its line carries `cd <dir> && ` as its prefix. Never hand over a generic goal such as "run the project's full test suite". Apply the idiom to the whole list; an idiom that takes one identifier per run becomes one command line per file. A group whose `scoping_idiom` is `null` runs no test in a step: its steps compile and report, and its full suite runs once in the final verification (E5). A group never yields an unrunnable line: a package group whose resolved `command` is `null` carries the root group's `command` and `cache_bypass` with a `null` idiom; only a project whose command resolved `none` has no line to run. A project with no workspace declaration has one root group, so its line is the one built before this rule. The run fails when any line fails. A run that can fail long writes its output to a log in the run's scratch folder.

**Degraded set (E4).** An untrusted selection inside a build runs the degraded set, never a full suite: the indicated tests, the regression guards, the compile line of `build_command` when it is not `null` (E6: a `null` build command is skipped with a note, never an error), and the `tests` and `groups` of the selection. The run reports the unresolved `files` and the `reason`. A `selected` run runs the same way; only the full suite is withheld until the final verification.

**Output contract (I11).** Every run of a command line returns, per line: its exit code, its summary line (passed, failed, skipped, duration) or an explicit statement that the summary is missing, and its failing tests. A run whose process was killed, whose output was truncated, or whose runner prints no summary states that the summary is missing and gives the exit code; it never invents counts (E14). A run with output in a log names the log path. Cards that write their own output contract refer to this section instead of restating it.

No run bypasses a runner cache except the full-suite line of the final verification, which carries the resolver's `cache_bypass` option when it is set, passed where the runner receives it: after `--` when the command is an npm script (`npm test -- --force`), and appended to the line otherwise (`turbo run test --force`).

## Final verification

The final verification is the one full-suite run of a command, on the final tree. `/sai-build` runs it as its final verification, `/sai-deep-review` reuses it, Direct Build runs it at its final step, and `/sai-merge` runs it on the final tree only after a conflict in production code or in a build or dependency file. It runs even when every earlier selection was trusted (E1).

1. **Skip rule (E2).** Skip the full suite when the final tree equals the tree of an earlier green full-suite run of the same run: the tree of `HEAD` equals the recorded tree, and no path changed outside the dirty baseline. `/sai-build` and `/sai-deep-review` record it in `full-suite-tree.txt` in the build directory; Direct Build and `/sai-merge` record it as the `full_suite_tree` field of their run state. A resumed run whose final verification passed but did not reach the commit takes this skip. Record the tree hash after each green full-suite run.
2. **Full suite.** Otherwise run the full suite once as one command line: the project's unit and integration command from the resolver, with its `cache_bypass` option when set. When `scoping_idiom` is `null`, the command is the full suite itself. When `command` is `none`, no test runs (E7).
3. **Classify.** A failing test is classified as § Classify a failing test does (flaky, pre-existing, new). Only new failures enter the correction rounds (E3). Each round reruns the failed tests plus the tests related to the files the correction changed; the full suite is not repeated within the same verification.
4. **Production files (E9).** `/sai-deep-review` runs the full suite in its final verification only when the run changed a production file. With an empty diff, no finding left to fix, or fix and expert stages that changed no production file, it runs no full suite.

## Classify a failing test

Classify lazily: only a test that fails is classified, in this order.

1. **Rerun at the current state.** Run each failing test once more. A test that passes is flaky: report it, and it never blocks.
2. **Run at the classification base.** Run `node <tool-path> swap --record <run directory>/swap.json --dirty-baseline <run directory>/baseline-dirty.txt <base option> --cwd <project root>` and record the swap path in the run's state when it keeps one. `swap` puts the base version of the run's files in the working tree, leaves the git index and the dirty git state alone, and prints `swapped`. The base option is the one the command card names: the change base (`--parent-branch <branch>`, or none for the default parent) for a run whose changes are committed, or `--base <sha>` for another base; `--paths-file <file>` (the JSON list of the repository paths the run changed, which requires `--base`) when the run's changes are not committed. Run the failing tests through the same kind of command line, from the directory of the group that holds each test, then run `node <tool-path> restore --record <run directory>/swap.json` whatever the outcome, an interrupted or failed run of the tests included, and read its verdict before anything else happens.
3. **Verdict.** A test that also fails at the base is **pre-existing**: report it, and it never blocks. A test that passes there, does not exist there (the change added it), or cannot run there is **new**, and it enters the fix loop of its command.
4. **Failures of the check itself.** When `swap` answers `refused` or a tool error, the failures count as new. When `restore` answers `failed`, the run blocks: nothing is edited, staged, or committed while base files are in the working tree, and the command's obstacle rules say how to recover.

Record the dirty git state before the run starts (`git status --porcelain` to `baseline-dirty.txt` in the run directory), so `swap` never touches work outside the run. When that state overlaps a file the run changed, `swap` answers `refused` and the failures count as new.

## Obstacles

An ambiguous command and a runner that fails before running any test (missing dependencies, a broken environment, a runner error) are one obstacle, `test-command`, under `@sai/policies/obstacle-escalation.md`: a budget of 3 attempts, each a different approach, and then escalation. The approaches, each different: settle an ambiguous command by reading the project's build files and documentation for the one that runs the unit and integration tests; repair the environment with the project's documented setup command (installing dependencies) through the executor; run the narrowest documented command that runs the tests. A run that cannot run a test never closes as if it had run one. A project with no test suite is not an obstacle.

## Closing report

The closing report of each command lists every test run with its selection result (`selected N` or `full <reason>`), the flaky tests, and the pre-existing failures. It states the final verification's full-suite result, or why no full suite ran: the tree-hash skip (E2), no production file changed (E9), or no test suite (E7).

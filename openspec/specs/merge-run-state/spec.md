# merge-run-state Specification

## Purpose
TBD - created by archiving change sai-merge-runs-goal-driven. Update Purpose after archive.

## Requirements

### Requirement: merge-run machine holds identifiers only

The `sai-state` registry SHALL register a `merge-run@1` machine built on the shared run core `sai-state/machines/run-core.js`. It SHALL accept the events `start {dir}`, `launch {method, branch, head, baseline}`, `stop {stop}`, `full-suite {tree}`, `attempt {obstacle}`, `escalate {obstacle}`, `answer {obstacle, choice}`, `record {ref, path}`, `close {outcome}`, and `status {}`. `full-suite` SHALL require a commit identifier as the tree hash and a running run, and SHALL store it in the `full_suite_tree` field, which records the tree hash of the last green full-suite run of the final verification (E2). `launch` SHALL require a method of `merge`, `rebase`, or `rebase-squash`, a branch, a pre-launch `HEAD` of 7 to 64 lowercase hex characters, an optional baseline path, and a running run. `stop` SHALL require a positive integer and a running run, and `close` SHALL clear the stop index. `record` SHALL accept the references `obstacle`, `finding`, `assumption`, `shortcut`, `simulation`, and `report-dir` as paths without duplicates, the `report-dir` reference listed in the run view as `report_dirs`, the `shortcut` reference, which names a stop's `stop-{n}-shortcuts.md`, as `shortcuts`, and the `simulation` reference, which names the pre-launch simulation file in its own private directory under the SAI temp root, as `simulations`. Each obstacle SHALL have a budget of three attempts, and an `answer` SHALL reset only that obstacle. Free text SHALL live in files in the run directory and never in an event.

#### Scenario: Launch records the run identifiers

- **WHEN** a running run receives `launch` with method `rebase`, a branch, a valid commit id, and a baseline path
- **THEN** the run state holds exactly those identifiers

#### Scenario: Invalid launch is rejected

- **WHEN** `launch` carries an unknown method, a malformed `HEAD`, or arrives after the run closed
- **THEN** the machine rejects the event and the state is unchanged

#### Scenario: Fourth attempt is refused

- **WHEN** an obstacle has spent three attempts
- **THEN** a further `attempt` for that obstacle is rejected as exhaustion

#### Scenario: The report directory is recorded once

- **WHEN** a running run receives `record` with ref `report-dir` and the same path twice
- **THEN** the run view lists that path once under `report_dirs`

#### Scenario: Shortcut files are recorded once

- **WHEN** a running run receives `record` with ref `shortcut` and the same path twice
- **THEN** the run view lists that path once under `shortcuts`

#### Scenario: The simulation file is recorded once

- **WHEN** a running run receives `record` with ref `simulation` and the same path twice
- **THEN** the run view lists that path once under `simulations`

### Requirement: Merge run session and run directory

The merge coordinator SHALL keep one `sai-state` session per run under the key `merge-{worktree_id}-{branch}`, where `worktree_id` is the value the `merge.js preflight` of the same invocation returns, so two worktrees, or two repositories, that integrate a branch of the same name never share a session; Claude Code and opencode SHALL use the same key. It SHALL create the run directory with `temp-root.js mkdtemp --harness <claude|opencode> --prefix merge-`, outside the repository, holding the provenance, baseline, reviews, hand-over files, the worker's report drafts, the obstacle, finding, and assumption files, and every diagnostic scratch file the run writes. Right after `start`, it SHALL open one report directory for the worker's saved reports with `subagent-reports.js open --harness <claude|opencode>` and emit `record` (`report-dir`) with the returned directory, so a replacement worker and a resumed run reuse it; when either tool reports an error the coordinator SHALL print it, emit `close` with outcome `stopped` once the run has started, and end the run before anything is launched. A completed or stopped run SHALL NOT block the next `start`. The run directory SHALL be removed with `temp-root.js remove`, and the report directory closed with `subagent-reports.js close`, only when the run completed, and the removal SHALL target only this run's own directory, the `dir` of its `start` event; no other directory of the SAI temp root SHALL be removed, and the directory of an earlier stopped run SHALL stay. A stopped, escalated, or unanswered run SHALL keep both directories and the report SHALL say where. When a state emit still fails after two retries with a corrected delivery form, the coordinator SHALL keep the same facts in `run-state.md` in the run directory and continue. A `rejected` emit that says `run is not running` or `run is not started` after `start` SHALL count as a failing emit with no retry: the run left the store, so the coordinator SHALL keep the facts in `run-state.md` with no new `spawn` or `start` and SHALL state the store loss in the closing report.

#### Scenario: Completed run removes its directory

- **WHEN** a run closes `completed`
- **THEN** its run directory is removed and its report directory closed, and a failed removal only adds a line naming the kept path

#### Scenario: Escalated run keeps its directory

- **WHEN** a run closes `escalated`
- **THEN** its run directory and report directory are kept and the closing report names their paths

#### Scenario: Earlier stopped run directory stays

- **WHEN** a run closes `completed` while the directory of an earlier stopped run of the same branch still exists
- **THEN** only the completed run's own directory is removed and the earlier directory stays

#### Scenario: Two worktrees keep separate sessions

- **WHEN** two worktrees of the same repository run `/sai-merge` for the same branch at the same time
- **THEN** each run keeps its session under its own `merge-{worktree_id}-{branch}` key, and neither run reads, closes, nor deletes the other's state

#### Scenario: Store loss uses the run-state fallback

- **WHEN** an emit after `start` is rejected with `run is not running` or `run is not started`
- **THEN** the coordinator keeps the run's facts in `run-state.md` without a new `spawn` or `start` or a state rebuild, and the closing report states the store loss

### Requirement: Interrupted merge run resumes from the store and the git state

After a context compaction, or when the start finds a run of the named branch in progress, the coordinator SHALL emit `status`, read the files the state references, and compare them with the git state (`MERGE_HEAD` or the rebase directory, unmerged and staged paths, and `git log`); the git state SHALL win over the store. It SHALL continue at the first unfinished part of the stop: a written but unstaged resolution is reviewed as it stands, a file that `stop-{n}-shortcuts.md` lists as a shortcut is not decided again but checked with `--phase materialized --partial` and staged, an unwritten stop starts at the shortcut, and an operation with nothing left to resolve goes to final verification. Without the store, it SHALL rebuild from the git state and the newest `merge-*` run directory holding `provenance.json` for the branch, and a missing run directory SHALL leave the baseline unavailable. A `running` or `escalated` stored run whose git state shows no merge or rebase in progress SHALL be closed `stopped` and reported as ended outside the run. A lost worker handle SHALL be replaced by a new worker, spending no attempt, that receives a hand-over file and the report directory recorded in the store (a new one opened when the store is unavailable), and an `escalated` stage SHALL ask its question again.

#### Scenario: Operation ended outside the run

- **WHEN** the store records a running merge run but git shows no merge or rebase in progress
- **THEN** the coordinator closes the run as `stopped` and reports that the operation ended outside the run

#### Scenario: Git state wins over the store

- **WHEN** the store and the git state disagree about the current stop
- **THEN** the coordinator continues from the git state

#### Scenario: A resumed run reuses its report directory

- **WHEN** a resumed run creates a new worker after its handle was lost
- **THEN** the new worker's first message opens with the `--report-dir` line naming the directory that `status` lists

#### Scenario: Applied shortcut is not decided again

- **WHEN** an interrupted run resumes at a stop whose `stop-{n}-shortcuts.md` already lists a shortcut file
- **THEN** the coordinator checks that file with `--phase materialized --partial` and stages it, or leaves it staged, without deciding it again

### Requirement: Merge coordinator states the merge-run event shape

The merge coordinator card SHALL state, where it introduces the `merge-run@1` machine, that every event is sent as flags whose `kind` names the event (`--set kind=<event>`), per `sai/policies/stage-machine.md` § Event delivery. Its run-state section SHALL list the fields each event takes: `start` takes `dir`; `launch` takes `method`, `branch`, `head`, and `baseline`; `stop` takes `stop`; `attempt`, `escalate`, and `answer` take `obstacle`, and `answer` also takes `choice`; `record` takes `ref` and `path`; and `close` takes `outcome`. It SHALL state that `dir`, `baseline`, `path`, and a branch that holds `/` travel as `--set-path` values and the other fields as `--set` values.

#### Scenario: Status event carries its kind

- **WHEN** the coordinator emits the opening `status` event to `merge-run@1`
- **THEN** it sends the event as flags with `--set kind=status`

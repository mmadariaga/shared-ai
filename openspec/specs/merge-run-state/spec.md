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

The merge coordinator SHALL keep one `sai-state` session per run under the key `merge-{worktree_id}-{branch}`, where `worktree_id` is the value the `merge.js preflight` of the same invocation returns, so two worktrees, or two repositories, that integrate a branch of the same name never share a session; Claude Code and opencode SHALL use the same key. `sai-state merge-open` SHALL open the session and create the run directory under the SAI temp root (prefix `merge-`), outside the repository, holding the provenance, baseline, reviews, hand-over files, the worker's report drafts, the obstacle, finding, and assumption files, and every diagnostic scratch file the run writes; it SHALL emit `start`, record the simulation file, and write `baseline-dirty.txt` and, with autostash, `stash-base.txt`, and an opening failure SHALL close a started run `stopped`, remove what it created, and end the run before anything is launched. Each worker creation SHALL open the worker's report directory and emit `record` (`report-dir`) with it, so a resumed run disposes the right one. A completed or stopped run SHALL NOT block the next opening. `sai-state merge-close` SHALL emit `close` and close the session, and SHALL remove the run directory, the simulation directory, and the recorded report directories only when the run completed, targeting only this run's own directories (the `dir` of its `start` event, the directory of its simulation record, and its report directories); no other directory of the SAI temp root SHALL be removed, and the directory of an earlier stopped run SHALL stay. A stopped, escalated, or unanswered run SHALL keep both directories and the report SHALL say where. When a state emit still fails after two retries with a corrected delivery form, the coordinator SHALL keep the same facts in `run-state.md` in the run directory and continue. A `rejected` emit that says `run is not running` or `run is not started` after `start` SHALL count as a failing emit with no retry: the run left the store, so the coordinator SHALL keep the facts in `run-state.md` with no new opening and SHALL state the store loss in the closing report.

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
- **THEN** the coordinator keeps the run's facts in `run-state.md` without a new opening or a state rebuild, and the closing report states the store loss

### Requirement: Interrupted merge run resumes from the store and the git state

After a context compaction, or when the start finds a run of the named branch in progress, the coordinator SHALL emit `status`, read the files the state references, and compare them with the git state (`MERGE_HEAD` or the rebase directory, unmerged and staged paths, and `git log`); the git state SHALL win over the store. It SHALL continue at the first unfinished part of the stop: a written but unstaged resolution is reviewed as it stands, a file that `stop-{n}-shortcuts.md` lists as a shortcut is not decided again but checked again with `merge.js shortcut` and staged, an unwritten stop starts at the shortcut, and an operation with nothing left to resolve goes to final verification. `sai-state merge-open` SHALL find the run that owns an operation in progress (`resumed`, `owned`, or `foreign`); without the store, it SHALL rebuild from the newest `merge-*` run directory holding `provenance.json` for the branch in this worktree whose `source_sha` is the commit the operation integrates, never from a run directory that a close kept (`closed.txt`, which `merge-close` and a stale close write), and a missing run directory SHALL leave the baseline unavailable. A `running` or `escalated` stored run whose git state shows no merge or rebase in progress SHALL be closed `stopped` by `merge-open` and reported as ended outside the run. A lost worker handle SHALL be replaced by a new worker, spending no attempt, that receives a hand-over file and its own report directory, and an `escalated` stage SHALL ask its question again.

#### Scenario: Operation ended outside the run

- **WHEN** the store records a running merge run but git shows no merge or rebase in progress
- **THEN** the coordinator closes the run as `stopped` and reports that the operation ended outside the run

#### Scenario: A closed run is never resumed

- **WHEN** a merge or rebase is in progress and the newest run directory of the branch holds `closed.txt`, or a `provenance.json` whose `source_sha` is not the integrated commit
- **THEN** `merge-open` answers `foreign` and creates nothing

#### Scenario: Git state wins over the store

- **WHEN** the store and the git state disagree about the current stop
- **THEN** the coordinator continues from the git state

#### Scenario: A resumed run gives the new worker its own report directory

- **WHEN** a resumed run creates a new worker after its handle was lost
- **THEN** the creation opens a new report directory, records it with `record` (`report-dir`), and the new worker reads its hand-over file first

#### Scenario: Applied shortcut is not decided again

- **WHEN** an interrupted run resumes at a stop whose `stop-{n}-shortcuts.md` already lists a shortcut file
- **THEN** the coordinator checks that file again with `merge.js shortcut` and stages it, or leaves it staged, without deciding it again

### Requirement: Merge coordinator states the merge-run event shape

The merge coordinator card SHALL point at `node <sai-state-path> --help merge-run@1` for the events, their fields, and their delivery forms, and SHALL restate none of them; that help SHALL list every event with its fields and the `--set` / `--set-path` delivery.

#### Scenario: Status event carries its kind

- **WHEN** the coordinator emits the opening `status` event to `merge-run@1`
- **THEN** it sends the event as flags with `--set kind=status`, the form the machine help gives

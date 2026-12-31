# unattended-start-upstream-check Specification

## Purpose

TBD - created by archiving change unattended-start-does-not-build. Update Purpose after archive.

## Requirements

### Requirement: Unattended start checks the upstream before any agent starts

An unattended start of `/sai-plan` or `/sai-direct-build` SHALL compare the current branch with its own upstream once, whatever the input form, after the branch rule selects a new or a kept branch and before the branch is created or any agent starts. For `/sai-plan`, `base.txt` in the run directory SHALL record the commit the change then starts from.

#### Scenario: Behind upstream, new branch

- **WHEN** an unattended start creates a new change branch and the current branch is behind its upstream
- **THEN** the new branch starts from the upstream commit without tracking, the local base branch stays in place, and for `/sai-plan` `base.txt` records that commit

#### Scenario: Behind upstream, kept branch

- **WHEN** an unattended start keeps the current branch and the branch is behind its upstream
- **THEN** the branch is fast-forwarded to the upstream before any agent starts, and for `/sai-plan` `base.txt` records the new HEAD

#### Scenario: Up to date or ahead

- **WHEN** the current branch is up to date with its upstream or only ahead of it
- **THEN** the start continues as before and the closing report carries no notice

#### Scenario: No upstream or detached HEAD

- **WHEN** the current branch has no upstream or HEAD is detached
- **THEN** the check is skipped and the closing report carries no notice

#### Scenario: Kept change branch behind the default branch

- **WHEN** a kept change branch is up to date with its own upstream and the default branch has newer commits
- **THEN** no update runs and the closing report carries no notice

### Requirement: Diverged, blocked, or unconfirmed base continues with a notice

The check MUST continue from the local HEAD and report a notice when the branch has diverged from its upstream, when uncommitted changes, untracked files, an ignored file that the upstream adds, or a Git refusal block the update, or when no upstream ref can be confirmed. A blocked update SHALL be detected before a new branch is created.

#### Scenario: Diverged branch

- **WHEN** the branch and its upstream each have commits that the other lacks
- **THEN** the change continues from the local HEAD and the closing report names the divergence

#### Scenario: Blocked update

- **WHEN** uncommitted or untracked changes block the update of a behind branch
- **THEN** the working tree is kept, the change continues from the local HEAD, and the closing report names the block

#### Scenario: Unconfirmed base

- **WHEN** an upstream is configured and no local upstream ref exists after the fetch
- **THEN** the change continues from the local HEAD and the closing report states that the base could not be confirmed

### Requirement: Fetch failure compares with the last known upstream

The check SHALL refresh only the remote of the branch upstream with `--prune`, within a 30-second limit. When the fetch fails and a last known upstream ref exists, the check SHALL compare with that ref and report that the ref may be stale.

#### Scenario: Fetch fails

- **WHEN** the fetch of the upstream remote fails and a last known upstream ref exists
- **THEN** the comparison uses that ref and the closing report states that the ref may be stale

### Requirement: The check never rebases, merges, or resets

The check MUST NOT rebase, create a merge commit on, or reset any branch. A kept branch SHALL advance only by fast-forward, in a step separate from the comparison, so that `/sai-plan` saves the result, its notices, and the pending update in `start-round.json` before the branch moves and marks the update complete after it writes `base.txt`.

#### Scenario: Kept branch cannot fast-forward

- **WHEN** a behind kept branch cannot be fast-forwarded
- **THEN** the branch is left unchanged and the change continues from the local HEAD with a notice

### Requirement: Resumed and attended runs keep their behavior

A resumed `/sai-plan` run MUST NOT check or update the branch again, and it SHALL finish only a fast-forward that its saved start-round decisions record as pending. An attended start MUST NOT run the check.

#### Scenario: Resumed run

- **WHEN** a `/sai-plan` run resumes after its start check
- **THEN** no check or update runs again and the recorded notices are repeated in the closing report

#### Scenario: Run interrupted before its update completed

- **WHEN** a resumed `/sai-plan` run holds a fast-forward recorded as pending
- **THEN** it finishes that fast-forward, also when the branch had already moved, writes the resulting HEAD to `base.txt`, and marks the update complete

#### Scenario: Attended start

- **WHEN** a start runs without `--unattended`
- **THEN** no upstream check runs

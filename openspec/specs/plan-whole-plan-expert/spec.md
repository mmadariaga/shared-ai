# plan-whole-plan-expert Specification

## Purpose

TBD - created by archiving change plan-expert-reviews-whole-plan-once. Update Purpose after archive.

## Requirements

### Requirement: The plan stage reviews the whole plan once

The `/sai-plan` coordinator SHALL run one plan stage after the design segment completes. The plan stage SHALL run the expert agent once over the whole plan, covering the specifications, the design, the stubs, and the plan tests together. Neither segment SHALL run an expert agent.

#### Scenario: a plan run reviews the whole plan once

- **WHEN** `/sai-plan` completes both segments with an `auto` or `ask` expert agent answer
- **THEN** the expert agent takes over the specifications, the design, and the plan tests in one plan stage after the design segment and corrects them, and neither segment runs a review

### Requirement: The plan stage makes temporary commits and one final commit

The plan stage SHALL make a temporary commit of the plan paths before the expert agent. It SHALL make a second temporary commit only when the expert changed a plan path. After the final verification passes, it SHALL squash the temporary commits into one final commit from the run base recorded in `base.txt`. The change telemetry commit SHALL NOT be squashed into the final commit.

#### Scenario: an expert change to a plan path adds a second temporary commit

- **WHEN** the expert changes a plan path during the review
- **THEN** the plan stage makes a second temporary commit, and the final commit squashes the temporary commits into one commit

#### Scenario: an expert agent that changes nothing adds no second commit

- **WHEN** the expert changes no plan path
- **THEN** no second temporary commit is made, and the final commit squashes the first temporary commit into one commit

### Requirement: A failed final verification stops the run and keeps the temporary commits

The plan stage SHALL run the final verification on the complete state: the plan test acceptance and a whole-solution compile with the resolved `build_command`, skipped when that command is `null`. When the expert agent is on, the expert SHALL correct a failing verification in at most three rounds. A failure after the last round SHALL stop the run with a stopped closing report that names the temporary commits, and SHALL make no final commit. With `--expert no`, a failing verification SHALL stop the run at once.

#### Scenario: a failure after the expert's last round keeps the temporary commits

- **WHEN** the final verification still fails after the expert's third correction round
- **THEN** the run stops with a stopped closing report that names the temporary commits, and no final commit is made

#### Scenario: no expert agent stops at the first failure

- **WHEN** the final verification fails and the expert agent answer is `no`
- **THEN** the run stops at once without a correction round

### Requirement: The expert's changes reach the design worker as one list

The plan stage SHALL send the expert's changes to the design worker as one list with one entry per change, each carrying its identifier and paths. The design worker SHALL answer each entry `accept` or `reject` with a reason, SHALL write no file, and SHALL add no change of its own. Feedback SHALL run at most three rounds.

#### Scenario: the design worker answers every entry

- **WHEN** the expert sends a list of three changes to the design worker
- **THEN** the worker answers each of the three entries with `accept` or `reject` and a reason, and changes no file

#### Scenario: the expert's version stands after the third round

- **WHEN** a disagreement remains after the third feedback round and the answer is `auto`
- **THEN** the expert's last version stands and the closing report records the disagreement

### Requirement: Plan review checks only the paths of the plan

The plan-stage review SHALL cover the plan paths only: the change artifacts under `openspec/changes/{name}/`, the stubs and plan tests the design segment wrote, and any new test file the expert adds. The first pass SHALL read the whole plan. Every later pass SHALL read the diff from the temporary commit T1 to the working tree and the untracked files of the plan paths, and nothing else.

#### Scenario: a later pass reads only the diff from the temporary commit

- **WHEN** the expert runs its second pass of the plan stage
- **THEN** it reads the diff from the temporary commit T1 to the working tree for the plan paths, and no other diff

### Requirement: Plan review undoes changes outside the plan paths

After every pass, the coordinator SHALL read the paths that the pass changed and compare them with the plan paths. The expert SHALL undo a change outside the plan paths by editing the file, and the closing report SHALL name that file.

#### Scenario: an out-of-path change is undone and reported

- **WHEN** a pass changes a file outside the plan paths
- **THEN** the expert undoes that change by editing the file, and the closing report names the file

### Requirement: Plan review decides alone under auto and asks once under ask

Under `auto`, the expert SHALL decide each finding alone and the coordinator SHALL ask nothing. Under `ask`, the coordinator SHALL ask one question only when a disagreement remains after the third feedback round: keep or revert the expert's final corrections of the stage. A revert SHALL go back to the expert, which SHALL undo the corrections by editing the files.

#### Scenario: ask with a remaining disagreement

- **WHEN** the answer is `ask` and a disagreement remains after the third feedback round
- **THEN** the coordinator asks once whether to keep or revert the expert's final corrections of the stage

### Requirement: Segments make no commit and the plan stage commits the plan paths

The plan stage SHALL check every plan path with `git check-ignore -q`, stage only the paths that are not ignored without force-adding, leave out paths that were already modified before the run began and are not its artifacts, and commit locally with `git commit -m "<subject>" -- <paths>`. Unrelated changes in the working tree SHALL stay unstaged. Invoking the command SHALL authorize these local commits only, and no stage SHALL push. Only the `/sai-plan` publication of a run that holds a recorded `yes` publication answer SHALL push the branch, after the final commit.

#### Scenario: an ignored change directory leaves no commit

- **WHEN** the repository ignores `openspec/changes/**` and the plan stage completes
- **THEN** no commit is created and the closing report says the paths were left uncommitted because the project ignores them

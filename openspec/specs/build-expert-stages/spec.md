# build-expert-stages Specification

## Purpose

TBD - created by archiving change build-expert-and-review-worker-patch. Update Purpose after archive.

## Requirements

### Requirement: Expert and review stages run only for an auto or ask answer

The `/sai-build` coordinator SHALL run the expert stage and the review stage only when the expert agent answer is `auto` or `ask`, after segment 1 completed and before the final verification. With the answer `no`, the build SHALL go straight from segment 1 to the final verification.

#### Scenario: Answer no skips both stages

- **WHEN** the expert agent answer is `no`
- **THEN** no stage runs and the build proceeds to the final verification

#### Scenario: Answer auto runs the expert stage before the review stage

- **WHEN** the expert agent answer is `auto` and segment 1 completed
- **THEN** the expert stage runs first, the review stage runs after it has closed, and the final verification follows both

### Requirement: Expert changes are relayed to the build worker as one list

The expert stage SHALL relay the expert's changes to the build worker of segment 1 as one list, and the build worker SHALL answer each entry with `accept` or `reject` and a reason, adding no change of its own. A rejected change SHALL stay as the expert made it until the expert decides again.

#### Scenario: Build worker answers each entry

- **WHEN** the expert reports changes in a pass of the expert stage
- **THEN** the coordinator relays them as one list and the build worker answers each entry with `accept` or `reject` and a reason

### Requirement: The build worker stays alive for the expert stage

When the expert agent answer is `auto` or `ask`, segment 1 SHALL keep its build worker alive instead of disposing it at the end of segment 1, and the coordinator SHALL dispose that worker when the expert stage closes.

#### Scenario: Build worker survives segment 1

- **WHEN** segment 1 completes under the answer `auto` or `ask`
- **THEN** its build worker is not disposed at the end of segment 1 and the coordinator disposes it when the expert stage closes

### Requirement: Each stage runs at most three feedback rounds and the expert decides last

The expert stage SHALL run at most three feedback rounds with the build worker, and the review stage SHALL run at most three counter-argument rounds. In both stages the expert SHALL have the last word after its last round, and that decision stands.

#### Scenario: Third round ends the expert loop

- **WHEN** the expert stage reaches its third feedback round with a disagreement still open
- **THEN** the expert's version stands and the disagreement is recorded in the closing report

#### Scenario: Counter-argument rounds end in the expert's decision

- **WHEN** the review stage reaches its third counter-argument round with a retirement still disputed
- **THEN** the expert's decision stands and the disagreement is recorded in the closing report

### Requirement: The ask answer asks the user once per stage

With the expert agent answer `ask`, the coordinator SHALL ask the user one question for a stage when that stage ends its feedback rounds with a disagreement still open, asking whether to keep or revert it, and a revert SHALL go back to the owner, which undoes it by editing the file. With the answer `auto`, the expert SHALL decide alone and the coordinator SHALL ask nothing.

#### Scenario: Open disagreement under ask is put to the user

- **WHEN** the expert agent answer is `ask` and a stage ends its third round with a disagreement still open
- **THEN** the user is asked once whether to keep or revert that disagreement

#### Scenario: Auto asks nothing

- **WHEN** the expert agent answer is `auto` and a stage ends with a disagreement still open
- **THEN** the coordinator asks the user nothing

### Requirement: A stage that changes nothing closes without a commit

A stage SHALL close at once, with no further round and no temporary commit, when the expert's pass changes no file in the expert stage, or when the review worker reports no patches in the review stage.

#### Scenario: Empty expert pass closes the stage

- **WHEN** a pass of the expert stage changes no file
- **THEN** the stage closes without feedback rounds and without a temporary commit

#### Scenario: Empty patch list closes the review stage

- **WHEN** the review worker reports an empty `patches` list
- **THEN** the review stage closes without a round and without a temporary commit

### Requirement: Each stage that changed files ends with one local temporary commit

When a stage closes with changes, the coordinator SHALL make one local temporary commit of the stage's paths, with the subject `chore(build): temporary commit of expert stage` or `chore(build): temporary commit of review stage`, checking each path with `git check-ignore` first, and SHALL push nothing.

#### Scenario: Expert stage with changes commits once

- **WHEN** the expert stage closes after the expert changed files
- **THEN** the coordinator makes one local temporary commit of those paths and pushes nothing

### Requirement: The review stage relays patches to the expert and bounds counter-arguments

The review stage SHALL dispatch the review worker in build patch mode with the previous temporary commit and the product paths, relay the review worker's patches to the expert as one list, and let the expert accept or retire each justification. A retirement that the review worker disputes SHALL go back to it as a counter-argument continuation, for at most three rounds, and the expert's decision SHALL stand at the end.

#### Scenario: Retired patch is undone by the expert

- **WHEN** the expert retires a patch of the review worker
- **THEN** the expert undoes the patch by editing the file, and the review worker may answer with a counter-argument for at most three rounds

### Requirement: The first expert pass reads the whole build and feedback reads the stage diff

The first pass of the expert stage SHALL read the whole build from the run base `base_sha`, the commit the run started from. Every later read of a stage, the expert's later passes and every relay to the build worker or the review worker included, SHALL be the diff from the previous temporary commit to the working tree for the product paths, plus their untracked files. The step commits of segment 1 SHALL count as the build's temporary commit. No snapshot and no review-delta tooling SHALL be used.

#### Scenario: Later expert pass reads from the previous temporary commit

- **WHEN** a second or later pass of the expert stage starts
- **THEN** it reads the diff from the previous temporary commit to the working tree, and the relay to the build worker names the same diff

### Requirement: Out-of-product changes are found by the coordinator

After every expert pass, every review-worker report, and every correction round of the final verification, the coordinator SHALL read the changed paths since the previous temporary commit over every path, untracked files included, minus the dirty-baseline paths recorded before segment 1, and SHALL send every path outside the product to the expert, which SHALL undo the change by editing the file.

#### Scenario: Review-worker patch outside the product

- **WHEN** the review worker's report leaves a changed file outside the product
- **THEN** the coordinator names it to the expert, the expert undoes it by editing the file, and the closing report lists it

### Requirement: The kept build worker reports to the stages' report directory

When the expert stage relays its first expert-change list, the coordinator SHALL open a report directory for the stages and the relay SHALL open with its `--report-dir` line, because segment 1 has already closed its own directories. When segment 1 created no build worker, or the kept one no longer answers, the coordinator SHALL create one with the ready handshake and a hand-over summary.

#### Scenario: Kept build worker answers after segment 1 closed

- **WHEN** segment 1 has closed its report directory and the expert stage relays its first list
- **THEN** the build worker saves its answers in the stages' report directory named by the relay

### Requirement: The build state survives a stopped run

The coordinator SHALL record the run base, the last temporary commit, the build directory with its dirty baseline, and the handled stages in `implement-run@1`, in fields that survive a fresh start of the implement run. A retry SHALL reuse the recorded run base, SHALL skip the stages when they are recorded as handled, and SHALL start over, saying so, when the run base is no longer an ancestor of `HEAD` or `HEAD` moved after the stages closed. The composing command owns these fields and the `expert_answer` answer, so `implement-run@1` SHALL accept them in every stage of the implement run: an idle session before the implement segment's first `start` (`/sai-deep-review` records them at Start, segments before its implement segment), a running or completed run, and a stopped one that a rerun takes up. The publication answer SHALL keep needing a running or completed run.

#### Scenario: Deep review records its build state before its implement segment starts

- **WHEN** `/sai-deep-review` emits `expert_answer`, `build_base`, `build_dir`, and `build_head` on an `implement-run@1` session that no `start` has opened yet
- **THEN** the machine records each of them, the session stays idle, and the build fields survive the `start` of the implement segment

### Requirement: The build state names its owning command

`implement-run@1` SHALL carry a `build_owner` field, the closed choice `build` or `deep-review`, accepted in every stage, kept across a fresh start of the implement run, and cleared by `build_reset`. The composing command SHALL record its own name with the run base, a start-over included. After an accepted entry verdict and before any question, `/sai-build` SHALL read the session, even when both answers were supplied as options; a `build_owner` of `deep-review` SHALL first ask whether to discard that state; a `discard` answer SHALL first restore every recorded `swap` (a failed restore ends the run), SHALL close a running or escalated implement run with outcome `stopped`, SHALL remove the discarded run's directories, emit `build_reset`, read the session again, take neither the recorded `expert_answer` nor `publication` answer of the discarded run, and start a new build that names the unsquashed temporary commits in its closing report, and a `stop` answer, a cancelled question, or a run that cannot ask SHALL end the run, writing nothing, with `Cannot start /sai-build: an interrupted /sai-deep-review of {name} holds its build state; rerun /sai-deep-review {name} to finish it.`

#### Scenario: An interrupted deep review blocks a build of the same change

- **WHEN** `/sai-deep-review {name}` stopped after its review commit, `/sai-build {name} --publish no` runs next, and the user answers `stop` to the discard question
- **THEN** the run ends with the refusal naming `/sai-deep-review {name}`, and the deep review's base and temporary commits stay untouched

#### Scenario: An abandoned deep review is discarded

- **WHEN** `/sai-deep-review {name}` stopped and the user answers `discard` when `/sai-build {name}` asks
- **THEN** the build retires the deep review's implement run, emits `build_reset`, starts the implement segment fresh, records its own base with `build_owner` `build`, takes no recorded answer of the deep review, and its closing report names the deep review's temporary commits left unsquashed

#### Scenario: Retry after a failed verification resumes at the final verification

- **WHEN** a run stopped on a failed final verification and `/sai-build {name}` runs again with `HEAD` at the last temporary commit
- **THEN** it keeps the recorded run base, runs no stage, reruns the final verification, and the final commit squashes every temporary commit of both attempts

### Requirement: The final verification runs the selected tests and artifact checks on the complete state

After the stages, the coordinator SHALL run the tests that `test-select.js` selects for the changed paths, plus `openspec validate` and `check-delta-headers.js` when change artifacts changed, on the complete state. When the verification fails, the expert SHALL correct the failure in at most three rounds, and each round SHALL rerun the verification.

#### Scenario: Passing verification leads to the final commit

- **WHEN** the selected tests and artifact checks pass on the complete state
- **THEN** the coordinator makes the final commit

#### Scenario: Failing verification goes to the expert

- **WHEN** the verification fails
- **THEN** the expert corrects the failure in at most three rounds and each round reruns the verification

### Requirement: A verification that still fails stops the run without a final commit

When the verification still fails after the expert's last round, the coordinator SHALL make no final commit, publish nothing, keep the temporary commits unsquashed on the branch, and end the run with a stopped closing report that names the temporary commits and the retry instruction `/sai-build {name}`.

#### Scenario: Stopped run keeps the temporary commits

- **WHEN** the verification still fails after the expert's third correction round
- **THEN** no final commit is made, nothing is published, the temporary commits remain on the branch, and the closing report names them with the retry instruction

### Requirement: The final commit squashes the temporary commits into one commit

When the final verification passes, the coordinator SHALL refuse the squash when the index holds a staged change, SHALL soft reset the branch to the run base `base_sha`, the commit the run started from and never the merge-base with the parent branch, which moves only this run's unpublished commits, SHALL add the product paths the correction rounds changed, and SHALL make one commit of the index with a Conventional Commits message of at most 50 characters, without pushing. The dirty-baseline paths and `SAI_LEARNINGS.md` SHALL stay out of it. The decision records SHALL be created before the final verification, so the final commit holds them; only the telemetry commit SHALL follow it.

#### Scenario: Passing run leaves one final commit

- **WHEN** the final verification passes
- **THEN** the run's temporary commits and the decision records are squashed into one commit of the whole build, the dirty-baseline paths stay uncommitted, and nothing is pushed

### Requirement: The stage product excludes bookkeeping and test paths

The product of the expert and review stages SHALL be the files the build changed against the run base, excluding the dirty-baseline paths recorded before segment 1, everything under `openspec/`, `SAI_LEARNINGS.md`, and the test paths that `tasks.md` records. A change that a stage makes outside the product SHALL be undone by the expert, by editing the file, and listed in the closing report.

#### Scenario: Change outside the product is undone

- **WHEN** a stage changes a file outside the product
- **THEN** the expert undoes the change by editing the file and the closing report lists it

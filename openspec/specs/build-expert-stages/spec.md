# build-expert-stages Specification

## Purpose

TBD - created by archiving change build-expert-and-review-worker-patch. Update Purpose after archive.

## Requirements

### Requirement: Expert changes are relayed to the build worker as one list

The expert stage SHALL relay the expert's changes to the build worker of segment 1 as one list, and the build worker SHALL answer each entry with `accept` or `reject` and a reason, adding no change of its own. A rejected change SHALL stay as the expert made it until the expert decides again.

#### Scenario: Build worker answers each entry

- **WHEN** the expert reports changes in a pass of the expert stage
- **THEN** the coordinator relays them as one list and the build worker answers each entry with `accept` or `reject` and a reason

### Requirement: The build worker stays alive for the expert stage

With every expert agent answer, segment 1 SHALL keep its build worker alive instead of disposing it at the end of segment 1, and the coordinator SHALL dispose that worker when the expert stage closes, or, while the implementer is the code owner, when the final verification ends.

#### Scenario: Build worker survives segment 1

- **WHEN** segment 1 completes under any expert answer
- **THEN** its build worker is not disposed at the end of segment 1 and the coordinator disposes it when the expert stage closes, or when the final verification ends while the implementer is the code owner

### Requirement: Each stage runs at most three feedback rounds and the expert decides last

The expert stage SHALL run at most three feedback rounds with the build worker, and the review stage SHALL run at most three counter-argument rounds. In both stages the code owner SHALL have the last word after its last round, and that decision stands.

#### Scenario: Third round ends the expert loop

- **WHEN** the expert stage reaches its third feedback round with a disagreement still open
- **THEN** the expert's version stands and the disagreement is recorded in the closing report

#### Scenario: Counter-argument rounds end in the expert's decision

- **WHEN** the review stage reaches its third counter-argument round with a retirement still disputed
- **THEN** the code owner's decision stands and the disagreement is recorded in the closing report

### Requirement: The ask answer asks the user once per stage

With the expert agent answer `ask`, the coordinator SHALL ask the user one question through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode) for a stage when that stage ends its last feedback round with a disagreement still open, asking whether to keep or revert the disputed changes. A revert, a cancelled question, or a dismissed question SHALL go back to the code owner, which undoes only the disputed changes by editing the files, and the agreed changes SHALL stay. With the answer `auto` or `no`, the code owner SHALL decide alone and the coordinator SHALL ask nothing.

#### Scenario: Open disagreement under ask is put to the user

- **WHEN** the expert agent answer is `ask` and a stage ends its last round with a disagreement still open
- **THEN** the user is asked once, through the native picker, whether to keep or revert the disputed changes, and a dismissal reverts only those

#### Scenario: Auto asks nothing

- **WHEN** the expert agent answer is `auto` and a stage ends with a disagreement still open
- **THEN** the coordinator asks the user nothing

#### Scenario: Answer no asks nothing

- **WHEN** the expert agent answer is `no` and the review stage ends with a dispute still open
- **THEN** the coordinator asks the user nothing and reports the disagreement

### Requirement: A stage that changes nothing closes without a commit

A stage SHALL close at once, with no further round and no temporary commit, when the expert's pass changes no file in the expert stage, or when the review worker reports no patches and `scope` attributes no change to it in the review stage. When `scope` attributes edits to the review worker that no patch names, the coordinator SHALL obtain a corrected report that justifies them as patches from the same worker, without repeating the work, and the stage SHALL continue with the answers of the code owner and its checkpoint.

#### Scenario: Empty expert pass closes the stage

- **WHEN** a pass of the expert stage changes no file
- **THEN** the stage closes without feedback rounds and without a temporary commit

#### Scenario: Empty patch list closes the review stage

- **WHEN** the review worker reports an empty `patches` list
- **THEN** the review stage closes without a round and without a temporary commit

### Requirement: Each stage that changed files ends with one local temporary commit

When a stage closes with changes, the coordinator SHALL make one local temporary commit of the stage's accepted and adopted product paths through the shared Git proof tool (`plan-git.js checkpoint --build-dir`), chained on the last temporary commit in a private index that leaves ignored, dirty-baseline, and unrelated staged paths out, with the subject `chore(build): temporary commit of expert stage` or `chore(build): temporary commit of review stage`, and SHALL push nothing.

#### Scenario: Expert stage with changes commits once

- **WHEN** the expert stage closes after the expert changed files
- **THEN** the coordinator makes one local temporary commit of those paths and pushes nothing

### Requirement: The first expert pass reads the whole build and feedback reads the stage diff

The first pass of the expert stage SHALL read the whole build from the run base `base_sha`, the commit the run started from. Every later read of a stage, the expert's later passes and every relay to the build worker or the review worker included, SHALL be the diff from the previous temporary commit to the working tree for the product paths, plus their untracked files; the review worker alone reads the whole build from `base_sha`. The step commits of segment 1 SHALL count as the build's temporary commits. No review-delta tooling SHALL be used; the Git proof tool's snapshots bound attribution only.

#### Scenario: Later expert pass reads from the previous temporary commit

- **WHEN** a second or later pass of the expert stage starts
- **THEN** it reads the diff from the previous temporary commit to the working tree, and the relay to the build worker names the same diff

### Requirement: Stage changes are attributed by the shared Git proof tool

Around every expert pass, every review-worker turn, every code-owner turn of the review stage, and every correction round of the final verification, the coordinator SHALL take a `snapshot` and classify the turn's delta with `scope` against the product, the report's claimed paths, and the dirty baseline, adopting unreported changes inside the product. A reported change inside the product SHALL be accepted; a reported change outside it SHALL go back to the code owner, which undoes it by editing the file; an unreported change inside the product SHALL be adopted and noted; an unreported change outside the product and the dirty baseline SHALL be neither undone nor committed and SHALL be named in the closing report, without stopping the run, except the root `SAI_LEARNINGS.md`, which SHALL be named too and whose change the final commit SHALL carry. A reported new file that did not exist at the snapshot, is not ignored, and lies in a directory other than the repository root that already holds a product file SHALL be classified in the same `scope` call (`--admit-new`) as in scope, appended to the product, and bound for the stage commit, except on a turn of the implementer as code owner, which writes only the product. Undelivered and invalid expert reports SHALL first go through the shared receiver recovery; only a confirmed failed report or exhausted recovery SHALL restore the stage, through `plan-git.js restore`, to the content preserved before its first pass, for the paths `scope` attributed to the expert, leaving the index, foreign, and baseline-dirty paths unchanged; when that attribution is uncertain, the run SHALL stop without overwriting and without marking the stage handled.

#### Scenario: Review-worker patch outside the product

- **WHEN** the review worker's report claims a changed file outside the product
- **THEN** the coordinator names it to the code owner, the code owner undoes it by editing the file, and the closing report lists it

#### Scenario: Foreign change outside the product is left in place

- **WHEN** a file outside the product changes during an expert pass and no report claims it
- **THEN** the coordinator neither undoes nor commits it, names it in the closing report, and the run goes on

### Requirement: The kept build worker reports to its segment-1 report directory

The first relay of the expert stage or of the review stage to the kept build worker SHALL open with the `--report-dir` line of the build worker's segment-1 directory, which the implement Close keeps open until that worker is disposed. When segment 1 created no build worker, or the kept one no longer answers, the coordinator SHALL fetch the GREEN worker binding and create one whose creation message is the first relay with its `--report-dir` line and a hand-over summary, with no ready handshake.

#### Scenario: Kept build worker answers in its segment-1 directory

- **WHEN** segment 1 has closed and the expert stage relays its first list to the kept build worker
- **THEN** the build worker saves its answers in its segment-1 report directory, named by the relay

### Requirement: The build state survives a stopped run

The coordinator SHALL record the run base, the last temporary commit, the build directory with its dirty baseline, and the handled stages in `implement-run@1` through the shared opening operation, in fields that survive a fresh start of the implement run. A retry SHALL reuse the recorded run base, SHALL skip the stages when they are recorded as handled (`done`, `review`, or `skipped`), SHALL skip only the expert stage when the closed expert stage is recorded (`expert`), and SHALL start over, saying so and naming the earlier temporary commits it leaves unsquashed, when the run base is no longer an ancestor of `HEAD` or a handled expert checkpoint exists and `HEAD` differs from the recorded build head. A missing build directory alone SHALL not redefine continuity. The composing command owns these fields and the `expert_answer` answer, so `implement-run@1` SHALL accept them in every stage of the implement run: an idle session before the implement segment's first `start` (Deep Review phase `prepare` binds them before its review segment, before its implement segment), a running or completed run, and a stopped one that a rerun takes up. The publication answer SHALL keep needing a running or completed run. `implement-run@1` SHALL carry `code_owner`, the closed choice `expert` or `implementer`, which `/sai-build` records as `implementer` when the expert fails for good, and which a rerun keeps; under the answer `no` nothing is recorded, because the answer alone names the implementer. The coordinator SHALL record `build_head` after every temporary commit, the decision-record commit included. `implement-run@1` SHALL NOT carry `review_base`; `expert_checkpoint` SHALL accept `expert`, which `/sai-build` records when the expert stage closes, after its temporary commit if any, and `review`, which it records when the review stage closes and the expert stage never ran in the build. A retry that finds `review` under `auto` or `ask` SHALL run the expert stage and then a new review stage.

#### Scenario: Deep review binds its build state before its implement segment starts

- **WHEN** `/sai-deep-review` calls `build-open` in phase `prepare`
- **THEN** the machine records `expert_answer`, `build_base`, `build_dir`, and `build_owner` without opening Implement, and the build fields survive the later `start`, and the build directory's dirty baseline leaves out the change's review and audit report paths, which the run commits itself

#### Scenario: Start-over reports unsquashed commits

- **WHEN** the recorded base is no longer an ancestor of `HEAD`
- **THEN** the opening starts over, clears the prior build fields, names the earlier temporary commits left unsquashed, and records its own base and owner

### Requirement: The build state names its owning command

`implement-run@1` SHALL carry a `build_owner` field, the closed choice `build` or `deep-review`, accepted in every stage, kept across a fresh start of the implement run, and cleared by `build_reset`. The composing command SHALL record its own name with the run base, a start-over included, through the shared opening operation. Before answers, both `/sai-build` and `/sai-deep-review` SHALL run one read-only inspection of the shared run and verify its canonical worktree binding; a foreign, unverifiable, or legacy run without ownership evidence SHALL stop and be preserved, with no automatic retirement or replacement. Ownership conflicts take precedence over answers, and only an explicit discard answer authorizes one retirement call: it restores every recorded swap first (stopping on failure naming the record with no further writes), retires active or escalated work as stopped, resets build state including `expert_checkpoint`, durably invalidates discarded answers and authorization, cleans only verified run-owned directories, preserves user work and earlier temporary commits, reports the latter as unsquashed, and starts the next run as new. A `stop` answer, a cancelled question, unattended conflict, or a question that cannot be asked SHALL end the run, writing nothing.

#### Scenario: An interrupted deep review blocks a build of the same change

- **WHEN** `/sai-deep-review {name}` stopped after its review commit, `/sai-build {name} --publish no` runs next, and the user answers `stop` to the discard question
- **THEN** the run ends with the refusal naming `/sai-deep-review {name}`, and the deep review's base and temporary commits stay untouched

#### Scenario: An abandoned deep review is discarded

- **WHEN** `/sai-deep-review {name}` stopped and the user answers `discard` when `/sai-build {name}` asks
- **THEN** the build discards the deep review's implement run, resolves answers on the fresh new state, opens the implement segment fresh with `build_owner` `build`, and its closing report names the deep review's temporary commits left unsquashed

#### Scenario: Unverifiable run is preserved

- **WHEN** the shared state has no worktree ownership evidence
- **THEN** Build or Deep Review stops with the inspection detail and retires, replaces, and cleans nothing

#### Scenario: Retry after a failed verification resumes at the final verification

- **WHEN** a run under `auto` stopped on a failed final verification and `/sai-build {name}` runs again with `HEAD` at the last temporary commit
- **THEN** it keeps the recorded run base, runs no stage, reruns the final verification, and the final commit squashes every temporary commit of both attempts

#### Scenario: Retry under no names a working path

- **WHEN** a run under the answer `no` stops on a failed final verification
- **THEN** the stopped report tells the user to fix the failing check and rerun `/sai-build {name}`, or rerun `/sai-build {name} --expert auto` so the expert stages run and correct it

### Requirement: Build opening records state and recovers resources before work

The shared `sai-state build-open` operation SHALL prepare or recover Build resources, open or recover the Implement run, and record Build fields, resolved answers, and matching publication evidence in one call before implementation work. It SHALL preserve the distinct Build and Implement dirty baselines, report directory, interrupted-run recovery, and Deep Review's earlier review baseline, own expert decision, scoped report exclusions, and absence of publication. A failed fresh opening SHALL retire its own incomplete new run if one was recorded, remove only resources it created, roll back its target evidence, leave prior state untouched, and stop before dispatch without leaving a ready-looking run. Recovery SHALL preserve progress, answers, attempt budgets, pending escalations, and swaps, may replace safely replaceable missing resources such as a report directory, and SHALL stop when safe recovery is impossible. It SHALL never invent publication authorization or replace an earlier run's matching evidence with current destination data.

#### Scenario: Build fields and answers are recorded at opening

- **WHEN** Build opens or recovers its run with resolved publication and expert answers
- **THEN** `build-open` records the build base, directory, owner, checkpoint rules, answers, and matching target evidence before any implementation work

#### Scenario: Failed opening leaves prior state

- **WHEN** a fresh opening fails after creating a directory
- **THEN** it removes the directory it created, leaves no ready-looking run, and stops before worker dispatch

### Requirement: The final verification runs the selected tests and artifact checks on the complete state

After the stages, the coordinator SHALL run the tests that `test-select.js` selects for the changed paths, plus `openspec validate` and `check-delta-headers.js` when change artifacts changed, on the complete state, taking a Git proof tool `snapshot` right before each verification run. When the verification fails, the code owner SHALL correct the failure in at most three rounds, also under the answer `no`, running the approved failed tests through the shared execution-proof tool and returning their receipts; each round SHALL rerun the verification, the coordinator running itself the related tests and every check whose proof is missing, stale, or out of scope, and a failed check SHALL stay a failure.

#### Scenario: Passing verification leads to the final commit

- **WHEN** the selected tests and artifact checks pass on the complete state
- **THEN** the coordinator makes the final commit

#### Scenario: Failing verification goes to the expert

- **WHEN** the verification fails and the expert is the code owner
- **THEN** the expert corrects the failure in at most three rounds and each round reruns the verification

### Requirement: A verification that still fails stops the run without a final commit

When the verification still fails after the code owner's last round, or its fix needs a test or a file outside the build, the coordinator SHALL make no final commit, publish nothing, keep the temporary commits unsquashed on the branch, and end the run with a stopped closing report that names the temporary commits and the retry instruction: `/sai-build {name}` under `auto` or `ask`; under `no`, fixing the failing check and rerunning `/sai-build {name}`, or rerunning `/sai-build {name} --expert auto`.

#### Scenario: Stopped run keeps the temporary commits

- **WHEN** the verification still fails after the code owner's third correction round
- **THEN** no final commit is made, nothing is published, the temporary commits remain on the branch, and the closing report names them with the retry instruction

### Requirement: The final commit squashes the temporary commits into one commit

When the final verification passes, the coordinator SHALL make the final commit with the shared Git proof tool's `finalize`, bound to the candidate snapshot of the passing verification run, which is refused when the working tree differs from the tree `finalize` would commit outside the dirty baseline, so the verified tree and the committed tree are the same: it squashes every temporary commit the build directory proves run-owned onto the run base `base_sha`, the commit the run started from and never the merge-base with the parent branch, keeping their committed content, adds the accepted correction paths, and makes one commit with a Conventional Commits message of at most 50 characters, without resetting the branch or pushing. Unrelated staged work SHALL stay staged; a tree changed after the verified snapshot SHALL be refused; an interrupted squash SHALL be completed from its pending record, never repeated; a run with nothing left to commit (`empty`, as on a rerun of an already built change with no pending `SAI_LEARNINGS.md` change) SHALL complete without a final commit and still reach telemetry, publication, and session close. On a same-run retry whose build directory was recreated, the commits from the run base SHALL be adopted as the run's temporary commits only when each one is the entry at its position in the run's commit ledger, kept in the worktree's Git directory under the run identity and base; a missing ledger or any foreign commit SHALL stop the recovery without rewriting history or touching the index. Each stage checkpoint SHALL refuse a path whose content changed after `scope` accepted it. The dirty-baseline paths SHALL stay out of it, and the root `SAI_LEARNINGS.md` SHALL join it with its pending change (an edit, a creation, or a deletion), even when the dirty baseline protects it. That change alone SHALL be enough for a final commit. The candidate snapshot SHALL include it, so it never causes `candidate-mismatch`. A `SAI_LEARNINGS.md` the project ignores SHALL stay out without stopping the run, a staged version that differs from both `HEAD` and the working tree SHALL be refused as `staged-conflict`, and an edit made after the final commit SHALL stay uncommitted while a repeated `finalize` answers `existing`. `build_reset` SHALL follow the final record. The decision records SHALL be created before the final verification and committed through the same tool, so the final commit holds them; only the telemetry commit SHALL follow it.

#### Scenario: Passing run leaves one final commit

- **WHEN** the final verification passes
- **THEN** the run's temporary commits and the decision records are squashed into one commit of the whole build, the dirty-baseline paths stay uncommitted, and nothing is pushed

#### Scenario: User-staged work survives the squash

- **WHEN** the user staged an unrelated file before the final commit
- **THEN** the final commit leaves it out and it stays staged with the same bytes

#### Scenario: Learnings written by the build join the final commit

- **WHEN** the build created the root `SAI_LEARNINGS.md`, or added, corrected, or deleted entries of it
- **THEN** the candidate snapshot passes and the final commit holds the file's pending change

#### Scenario: Learnings modified before the run join its final commit

- **WHEN** the root `SAI_LEARNINGS.md` was already modified before the run started, so the dirty baseline lists it
- **THEN** the final commit of that run holds the file's pending change, and every other dirty-baseline path stays uncommitted

#### Scenario: A staged deletion of the learnings file is committed

- **WHEN** the root `SAI_LEARNINGS.md` is deleted and the deletion is already staged
- **THEN** the candidate snapshot passes and the final commit deletes the file

#### Scenario: An ignored learnings file stays out

- **WHEN** the project ignores `SAI_LEARNINGS.md` in git
- **THEN** the final commit leaves the file out and the run ends normally

#### Scenario: Learnings are the only pending change

- **WHEN** a rerun of an already built change finds `SAI_LEARNINGS.md` as the only pending change
- **THEN** the run makes its final commit with that file alone instead of answering `empty`

#### Scenario: A stopped run leaves the learnings for the retry

- **WHEN** the run stops before its final commit with `SAI_LEARNINGS.md` modified
- **THEN** the file stays modified and uncommitted, and the final commit of the retry includes it

### Requirement: The stage product excludes bookkeeping and test paths

The product of the expert and review stages SHALL be fixed once when the stages open, as the files the build committed against the run base (`base_sha` to the recorded `build_head`), excluding the dirty-baseline paths recorded before segment 1, everything under `openspec/`, `SAI_LEARNINGS.md`, and the test paths that `tasks.md` records; the stages and the correction rounds of the final verification SHALL reuse it. A reported change that a stage makes outside the product SHALL be undone by the code owner, by editing the file, and listed in the closing report.

#### Scenario: Change outside the product is undone

- **WHEN** a stage reports a change to a file outside the product
- **THEN** the code owner undoes the change by editing the file and the closing report lists it

#### Scenario: A foreign untracked file stays out of the product

- **WHEN** an untracked file the build did not commit exists when the stages open
- **THEN** it is not part of the product and no stage commit takes it

### Requirement: The expert stage runs only for an auto or ask answer and the review stage for every answer

The `/sai-build` coordinator SHALL run the expert stage only when the expert agent answer is `auto` or `ask`, and SHALL run the review stage under every expert agent answer, after segment 1 completed and before the final verification. With the answer `no`, the build SHALL run only the review stage, with the implementer as code owner, and then the final verification.

#### Scenario: Answer no runs only the review stage

- **WHEN** the expert agent answer is `no` and the product is not empty
- **THEN** no expert stage runs, the review stage runs with the implementer as code owner, and the build proceeds to the final verification

#### Scenario: Answer auto runs the expert stage before the review stage

- **WHEN** the expert agent answer is `auto` and segment 1 completed
- **THEN** the expert stage runs first, the review stage runs after it has closed, and the final verification follows both

#### Scenario: Empty product skips the stages without creating workers

- **WHEN** the product fixed when the stages open is empty, as on a rerun of an already built change
- **THEN** the coordinator records `expert_checkpoint` `skipped`, creates no expert, build worker relay, or review worker, disposes the kept build worker at once, reports that no stage ran because no product changed, and goes on to the final verification

#### Scenario: Retry holding the closed expert stage runs only the review stage

- **WHEN** a run recorded `expert_checkpoint` `expert`, stopped before the review stage closed, and `/sai-build {name}` runs again with `HEAD` at the recorded build head
- **THEN** it skips the expert stage, runs the review stage over the whole build from `base_sha`, and creates an expert through the expert worker pass when the review stage needs one and none is alive

### Requirement: The review stage relays patches to the code owner and bounds counter-arguments

The review stage SHALL dispatch the review worker in build patch mode with the run base `base_sha`, so the worker reads the whole build, the changes of every stage and its own earlier patches, for the product paths. It SHALL relay the review worker's patches to the code owner as one list, and let the owner accept or retire each justification; the owner undoes each retired patch by editing the file. A retirement that the review worker disputes SHALL go back to it as a counter-argument continuation, for at most three rounds, and the code owner's decision SHALL stand at the end.

#### Scenario: The review stage reviews the whole build from the run base

- **WHEN** the review stage dispatches the review worker
- **THEN** the worker's base is `base_sha`, so its diff holds the changes of the expert stage, of its own patches, and of the build

#### Scenario: Retired patch is undone by the code owner

- **WHEN** the code owner retires a patch of the review worker
- **THEN** the code owner undoes the patch by editing the file, and the review worker may answer with a counter-argument for at most three rounds

### Requirement: The code owner answers the review stage and the final corrections

The code owner SHALL be the expert while the expert stage ran and delivered, and the implementer otherwise: under the answer `no`, and after the expert failed for good during its stage or later. The implementer SHALL act as code owner through `sai/commands/implement/review-patch-list.md`, editing only the product. When the expert fails for good during its stage, the code from before the stage SHALL be restored; when it fails for good later, the accepted changes of its closed stage SHALL stay. In both cases the implementer SHALL own the review and the final corrections from then on. When the implementer, its replacement included, fails for good as code owner, the build SHALL stop with no final commit and no publication, and in the review stage the patches of that stage SHALL be undone first.

#### Scenario: Expert failure hands ownership to the implementer

- **WHEN** the expert fails for good during the expert stage
- **THEN** the code from before the stage is restored, the implementer becomes the code owner of the review stage and of the final corrections, and the run state records `code_owner` `implementer`

#### Scenario: Rerun with an expert after a build reviewed under no

- **WHEN** a build whose review closed under `no` runs again with `--expert auto`
- **THEN** the expert stage and a new review of the whole build run, with the expert as code owner

#### Scenario: Implementer fails for good in the review stage

- **WHEN** the implementer is the code owner and both it and its replacement fail in the review stage
- **THEN** the patches of the stage are undone and the build stops with no final commit and no publication

#### Scenario: Final verification correction under no is owned by the implementer

- **WHEN** the answer is `no` and the final verification fails
- **THEN** the implementer corrects the failure in at most three rounds and each round reruns the failed tests and the related tests

### Requirement: A review worker that fails for good stops the build

When the review worker fails for good, the coordinator SHALL undo the patches of the review stage, make no final commit, publish nothing, and leave the stage unrecorded, so a rerun resumes at the review stage.

#### Scenario: Failed review worker stops the build

- **WHEN** the review worker dies, reports `failed`, or stays invalid after one return
- **THEN** its patches are undone and the build stops with no final commit and no publication

### Requirement: Review findings become pending findings of the build

A defect that the review worker finds and whose fix creates or changes a test or a fixture SHALL NOT be patched. The review worker SHALL report it as a `findings` entry, and the coordinator SHALL add it to the pending findings of the build directory, which feeds the PR or MR, with its identifier, its issue, and its location.

#### Scenario: Test-needing defect is reported as a pending finding

- **WHEN** the review worker reports a defect that needs a test change
- **THEN** no file changes for it, and it appears in the closing report and in the pending findings of the build

# plan-whole-plan-expert Specification

## Purpose
Finish the integrated plan of a `/sai-plan` run: one expert agent pass over the whole plan, one review of its corrections, verification, one reconciliation when corrections remain, and one local final commit.

## Requirements

### Requirement: The plan stage reviews the whole plan once

The `/sai-plan` coordinator SHALL run one plan stage after the design segment completes. With an `auto` or `ask` expert agent answer, the plan stage SHALL run the expert agent over the whole plan, covering the specifications, the design, the stubs, and the plan tests together. With the `no` answer the plan stage SHALL run no expert agent, because Design supplied the final validation before its segment closed. Neither segment SHALL run an expert agent.

#### Scenario: a plan run reviews the whole plan once

- **WHEN** `/sai-plan` completes both segments with an `auto` or `ask` expert agent answer
- **THEN** the expert agent takes over the specifications, the design, and the plan tests in one plan stage after the design segment, and neither segment runs a review

#### Scenario: no expert runs the plan stage without one

- **WHEN** both segments complete and the answer is `no`
- **THEN** the plan stage creates no expert agent and goes from Design's final proof to the final commit

### Requirement: The plan stage verifies before it commits

With an `auto` or `ask` answer the plan stage SHALL keep one temporary checkpoint, T1, when eligible changes exist, and otherwise use the current owned base; that checkpoint is the comparison base for every later pass and out-of-path check, and no second temporary checkpoint SHALL be created. With the `no` answer and no earlier temporary commit, it SHALL verify the plan and then make only the final local commit, with no temporary checkpoint and no reset; the expert diff base is therefore not kept on that path. On the direct path a failure SHALL leave the plan in the working tree and SHALL make no final commit.

A recovered run SHALL confirm and keep the temporary commits it owns, its original base, and its original answers, and SHALL consolidate only the commits it can prove it owns. A context compaction inside the same invocation SHALL reuse the recorded checkpoint.

#### Scenario: the direct path commits without a checkpoint

- **WHEN** a run with the answer `no` and no earlier temporary commit passes its final verification
- **THEN** the plan stage makes the final local commit directly, with no temporary commit and no reset

#### Scenario: a failed direct path leaves the tree uncommitted

- **WHEN** the final verification fails on the direct path
- **THEN** the run stops with the plan still in the working tree and no final commit and no publication

#### Scenario: an expert run keeps T1 only

- **WHEN** the expert changes a plan path during the plan stage
- **THEN** no second temporary checkpoint is created and the later passes and scope checks use T1, or the applicable base when no T1 was made

### Requirement: A failed final verification stops the run and keeps its evidence

The plan stage SHALL run the final verification on the complete state: the plan test acceptance and a whole-solution compile with the resolved `build_command`, skipped when that command is `null`. When the expert agent is on, the expert SHALL correct a failing verification in at most three rounds, and those rounds SHALL be independent of the review of its corrections and of the reconciliation question. A failure after the last round SHALL stop the run with a stopped closing report that names the temporary commits and the working edits it retained, and SHALL make no final commit and publish nothing. With the `no` answer, a failing final verification SHALL stop the run at once. Neither path SHALL discard owned temporary commits or the expert's working edits.

#### Scenario: a failure after the expert's last round keeps the evidence

- **WHEN** the final verification still fails after the expert's third correction round
- **THEN** the run stops with a stopped closing report that names the temporary commits and retained edits, and no final commit is made

#### Scenario: no expert agent stops at the first failure

- **WHEN** the final verification fails and the expert agent answer is `no`
- **THEN** the run stops at once without a correction round

### Requirement: Design reviews the expert's corrections once

After the expert's corrections, the plan stage SHALL send Design one consolidated list of the changes when anything changed, one entry per change with its identifier, paths, and reason, and the test changes included. Design SHALL answer each entry `accept` or `reject` with a reason, SHALL edit no file, and SHALL add no change of its own. Only objections SHALL get one further expert response that resolves them, and no second Design review SHALL run. This review SHALL be separate from the three verification correction rounds. Test changes SHALL still reach Design for technical feedback on coverage, bounds, and write-back without reopening the review.

#### Scenario: the design worker answers every entry once

- **WHEN** the expert sends a list of three changes to Design
- **THEN** Design answers each of the three entries with `accept` or `reject` and a reason, edits no file, and no second review follows

#### Scenario: only objections continue the expert

- **WHEN** Design accepts every entry of the consolidated list
- **THEN** no further expert response runs for that list, and the run continues to verification and then to its one reconciliation question when corrections remain

#### Scenario: a verification correction does not reopen the review

- **WHEN** a verification correction changes a plan path after Design answered the list
- **THEN** the correction is verified on its own and no second consolidated list is sent

### Requirement: Plan review checks only the paths of the plan

The plan-stage review SHALL cover the plan paths only: the change artifacts under `openspec/changes/{name}/`, the stubs and plan tests the design segment wrote, and any new test file the expert adds. The first pass SHALL read the whole plan. Every later pass SHALL read the delta from T1, or from the applicable base when no T1 was made, to the working tree, plus the applicable untracked files of the plan paths, and nothing else.

#### Scenario: a later pass reads only the delta from the base

- **WHEN** the expert runs its second pass of the plan stage
- **THEN** it reads the delta from T1 to the working tree for the plan paths and no other diff

### Requirement: Plan review detects and undoes changes outside the plan paths

After every expert intervention, a failed or missing report included, the coordinator SHALL take a deterministic snapshot and check the paths the intervention changed against the plan paths, before it continues. It SHALL route an attributable out-of-path edit back to the expert, which SHALL undo it by editing the file, and the closing report SHALL name those paths. The run SHALL leave unrelated work alone and SHALL stop when scope or ownership cannot be established.

#### Scenario: an out-of-path change is undone and reported

- **WHEN** an intervention changes a file outside the plan paths
- **THEN** the check names that file, the expert undoes it by editing, and the closing report reports it

#### Scenario: an unverifiable scope result stops the run

- **WHEN** the scope check cannot establish which paths the intervention changed
- **THEN** the run stops instead of continuing from unverified edits

### Requirement: Plan reconciles once under ask whenever corrections remain

Under `auto`, the coordinator SHALL decide the fate of the corrections itself and ask nothing. Under `ask`, after the final verification, it SHALL ask one native question whenever corrections remain, even when Design agrees with all of them, and SHALL ask nothing when no correction remains. The question SHALL summarize the complete set, the verification corrections and the outstanding objections included, SHALL offer to keep or to revert that set, and SHALL mark the recommended option with a brief reason grounded in the changes; the recommendation SHALL NOT answer the question. A dismissed or unavailable answer SHALL stop the run, and no answer SHALL be recorded as given. A revert SHALL go back to the expert, which SHALL undo the corrections by editing the files, and the run SHALL verify the resulting tree again before committing without silently reapplying rejected work. After a context compaction the run SHALL use the recorded answer and pending step instead of asking again.

#### Scenario: ask with corrections that Design accepted

- **WHEN** the answer is `ask`, corrections remain after verification, and Design accepted all of them
- **THEN** the coordinator asks once whether to keep or revert the set, with the recommended option marked and justified

#### Scenario: ask with no remaining correction

- **WHEN** the answer is `ask` and the expert left no correction
- **THEN** no reconciliation question is asked

#### Scenario: a reverted set is verified again

- **WHEN** the user chooses to revert the corrections
- **THEN** the expert undoes them by editing, the tree is verified again, and no rejected correction is reapplied before the commit

### Requirement: The plan stage commits the plan paths locally and deterministically

The plan stage SHALL own the local Git operations through the `plan-git.js` tool, consuming its verdicts rather than assembling Git commands: path eligibility and protection, the conditional T1 checkpoint, the out-of-scope check after every expert intervention, and the final consolidation. `sai/policies/tool-resolution.md` SHALL list `plan-git.js` among the resolvable tools, the existing `sai-tools` projection SHALL install it for both harnesses with no per-tool `sai/install-manifest.json` entry, and this contract SHALL leave its invocation form to the tool's `--help` and the Plan cards. Invoking the command SHALL authorize these local commits only, and no stage SHALL push. The tool is shared with the implement segment and `/sai-build` through its `--build-dir` mode; Plan's `--run-dir` mode SHALL keep its inputs, verdicts, records, and guarantees unchanged.

The final commit SHALL be made directly when the run holds no run-owned temporary commit, SHALL consolidate only proven run-owned temporary commits, inherited ones included, against the recorded base when they exist, and SHALL NOT be created empty. It SHALL include the eligible new test files, SHALL leave out ignored paths without force-adding, SHALL leave out paths that were already modified before the run began and are not its artifacts, and SHALL leave unrelated staged, unstaged, and untracked work untouched. It SHALL make no remote operation. The change telemetry commit SHALL NOT be consolidated into the plan commit. Only the `/sai-plan` publication of a run that holds a recorded `yes` publication answer SHALL push the branch, after the final commit.

#### Scenario: an ignored change directory leaves no commit

- **WHEN** the repository ignores `openspec/changes/**` and the plan stage completes
- **THEN** no commit is created and the closing report says the paths were left uncommitted because the project ignores them

#### Scenario: unrelated pre-existing work stays out

- **WHEN** a plan path was already modified before the run began and the change is not its artifact
- **THEN** the final commit leaves that path out and reports it

#### Scenario: telemetry stays a separate commit

- **WHEN** change telemetry wrote `telemetry.md` before the plan stage closed
- **THEN** its commit is not consolidated into the plan commit

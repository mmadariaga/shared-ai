# `/sai-build` expert and review stages

Run this after segment 1 completed and before the final verification of `sai/commands/build/coordinator.md`, with every expert answer. It has two stages, each followed by one local temporary commit that the coordinator makes after the stage's feedback rounds have closed:

1. **Expert stage** (answers `auto` and `ask` only): the expert takes over the whole build and corrects the code; the build worker answers each change.
2. **Review stage** (every answer): the review worker reviews the whole build, from the run base to the working tree, and patches it; the code owner answers each patch (§ Code owner).

With the answer `no`, no expert stage runs and only the review stage runs. `/sai-deep-review` takes only the expert stage, as its card says.

Skip rules, by the run state's `expert_checkpoint`:

- `done` or `skipped`: skip both stages; the run goes on to the final verification.
- `expert`: skip the expert stage and run the review stage (a retry interrupted between the stages).
- `review` (the review closed and no expert ran): under `no`, skip both stages; under `auto` or `ask`, run the expert stage and then the review stage again, over the whole build.
- absent: under `no`, run the review stage only; under `auto` or `ask`, run both stages.

## Diff and paths

- **Run base and build state.** `base_sha`, `build_head`, the build directory with its `baseline-dirty.txt`, and the `plan-git.js` calls are the ones `sai/commands/build/coordinator.md` § Build state records. The previous temporary commit is the recorded `build_head`: the build commit after segment 1, then each stage's temporary commit.
- **Product.** Fixed once, when the first stage opens: the files the build committed against the run base (`git diff --name-only <base_sha> <build_head>`), minus the baseline-dirty paths, everything under `openspec/`, `SAI_LEARNINGS.md`, and the test paths that `tasks.md` records. Write it to `product.txt` in the build directory, one path per line, when that file is absent; the stages and the correction rounds of the final verification reuse it, and a correction round that finds it absent computes it the same way. It is the allowed write path set of the code owner and of the review worker.
- **Empty product.** When the product is empty, no stage runs: emit `expert_checkpoint` `skipped`, create no expert, build worker relay, or review worker, dispose the kept build worker at once, and report `no stage ran: no product change`.
- **Reads.** The expert's first pass reads the whole build from the run base. Every later read of the expert stage, the expert's later passes and every relay to the build worker included, is the diff from the previous temporary commit to the working tree: `git diff <build_head> -- <product>` plus the untracked files of the product. The review worker reads the whole build from the run base: `git diff <base_sha> -- <product>` plus the untracked files of the product, so it holds the changes of every stage and the earlier patches. A change its owner retracts is undone by editing the file, never by a git restore.
- **Attribution.** Run `snapshot --preserve-file <build directory>/product.txt` before every expert pass, review-worker turn, code-owner turn of the review stage, and correction round of the final verification, adding `--keep-preserved` after the first turn of a stage or of the rounds. After its accepted report run `scope --snapshot <token> --paths-file <build directory>/product.txt --changes-file <claims> --adopt-unreported --admit-new`, where the claims are the `paths` of the expert's findings, of the review worker's patches, or of the code owner's changes (the implementer's are its report's `changed_files`). Omit `--admit-new` on a turn of the implementer as code owner: it writes only the product. `in_scope` and `adopted` paths are the stage's accepted paths; note each adopted one. `admitted` paths joined `product.txt`. Every other `out_of_scope` path goes back to the code owner, which undoes that change by editing the file, and the closing report names it. `unknown` paths are neither undone nor committed: the closing report names them, and the run goes on. A refusal or a tool error ends the pass like a failed report.

## Code owner

The code owner is the expert while the expert stage ran and delivered, until it fails for good (E7). Otherwise the implementer owns the build: under `no`, and after an expert failure. The code owner answers the review stage's patches and the final verification's corrections.

- Under `no`, emit no `code_owner`: the answer alone makes the implementer the owner, so a rerun with `--expert auto` or `ask` gives the build to its expert (E10).
- When the expert fails for good during its stage, the code from before the stage is restored (§ Expert stage step 2) and the implementer becomes the owner: emit `code_owner` `implementer`.
- When the expert fails for good later, in the review stage or in a correction round, emit `code_owner` `implementer`. The accepted changes of its closed stage stay. Run `scope` for the failed pass with no claim, so the edits it left are adopted, then send the open list of that round to the implementer as a fresh list; the round is not spent.
- A run that holds `code_owner` `implementer` keeps it across a rerun, so the rerun keeps the implementer as owner.
- The implementer fails for good (E13) when its report stays invalid after one return, it dies, or it reports `failed`, and the replacement created with a hand-over summary (§ Workers, **Build worker**) fails the same way.
- When the owner is the expert and no expert is alive, create a new one with a hand-over summary: the brief of the procedure it answers, the stage diff, and the changes its earlier passes made.

## Workers

- **Report directories.** Each worker has its own (`@sai/policies/subagent-coordinator.md` § Directory and expected file): the build worker keeps that of segment 1, and the review worker's and the expert's are opened at their creation (`sai/policies/expert.md` § Worker pass, step 1, for the expert). Close each directory after its worker is disposed.
- **Build worker.** The GREEN worker of segment 1, which the implement Close leaves alive when this command runs next. Segment 1 has already removed its run directory and left this worker's report directory open. When segment 1 created no GREEN worker (a resumed run whose tasks were already done) or the kept one is disposed, dead, or failed, Fetch? `@sai/orchestration/workers/bindings/green-worker.md` and create one through that binding and `subagent-coordinator.md` in a new directory, with the pending relay and a hand-over summary as its creation message (E6). Receive its answers with `--command implement`.
- **Review worker.** Fetch? `@sai/orchestration/workers/bindings/review-worker.md` and create `sai-4-review-worker` through that binding and `subagent-coordinator.md`, with the task message of § Review stage step 1 as its creation message. Receive its reports with `--command build-review`.
- **Expert.** The same `sai-expert-worker` serves the expert stage, the review stage when it is the code owner, and the correction rounds of the final verification. Create it on first need, in whichever stage or correction round that is: Fetch? `@sai/policies/expert.md` and follow its § Worker pass with the brief of § Expert stage step 1. Receive its reports with `--command expert`. A report that stays invalid after the single return of `expert.md` § Worker pass, a dead expert, or a `failed` report is a failed pass here (§ Expert stage step 2).
- **Dispose.** As `@sai/policies/subagent-coordinator.md` § Dispose says, in every outcome: the build worker when the expert stage closes, or at once when the skip rules leave no expert stage to run, unless the implementer is the code owner (then when the final verification ends); the review worker when the review stage closes; the expert when the final verification ends.

## Expert stage

1. Create the expert (§ Workers), after the pass's `snapshot`. Its brief: mode `mutations`, the product as `Product:`, the product plus any necessary new production file in a non-root directory that already holds a product file (named in the finding's `paths`) as `Allowed write paths:`, `proposal.md`, `specs/`, `design.md`, and `tasks.md` as `Approved scope:`, and as `Procedure:` the mutations procedure of `sai/commands/expert/brief.md` followed by the build procedures of § Expert procedures below.
2. Receive its report. Its findings with `paths` are its changes. A failed pass (§ Workers) costs one line in the closing report and closes the stage with no further round and no temporary commit: run `scope` with no claim for that pass, then `restore` the stage's accepted paths and that scope's `in_scope` paths to their pre-stage content. `restore-uncertain` restores nothing: stop the run as a refusal does, emitting no `expert_checkpoint`. After a restored failed pass the expert has failed for good: emit `code_owner` `implementer` (§ Code owner).
3. Run the attribution.
4. Relay the changes to the build worker as **one expert-change list** (`sai/commands/implement/expert-change-list.md`): one entry per change with its identifier and paths, the stage diff command `git diff <build_head> -- <product>`, and the change name. The build worker answers each entry `<identifier>: accept|reject — <reason>` in `summary` and adds no change of its own. A rejected change is left as the expert made it.
5. Continue the same expert with the build worker's answers (§ Expert procedures, feedback round), then repeat from step 2. At most three feedback rounds run. After the third, the expert's version stands.
6. When a pass changes no file, no further round runs. The stage makes no temporary commit only when no pass of it changed a file; changes of earlier passes get step 8's commit.
7. Under `ask`, apply § Decision when a rejection is still open.
8. When the stage closed with changes, make its temporary commit: write the stage's accepted paths to `stage-paths.txt` in the build directory and run `checkpoint --paths-file <that file> --message "chore(build): temporary commit of expert stage"`. On `committed`, emit `build_head` with its commit (§ Build state of the coordinator). No push.
9. Under `/sai-build`, whenever the stage closes (after step 8, after a pass that changed nothing, or after a restored failed pass), emit `expert_checkpoint` `expert`.

## Review stage

1. On a rerun, a product path whose working content differs from `build_head` holds a patch that an interrupted review stage left: add it to the list of step 3 with the justification `left by an interrupted review stage`, and count its path among the stage's accepted paths. Take the turn's `snapshot`, then send the review worker one task message (its creation message when none is alive): the brief `mode: patch`, the change name, the run base (`base_sha`) as the commit it diffs from, so it reads the whole build, the product paths, and the change artifacts (`proposal.md`, `specs/`, `design.md`, `tasks.md`). It follows `sai/commands/review/worker.md` § Build patch mode: its patches stay in the working tree, and it commits nothing.
2. Receive its report and run the attribution. A defect that needs a test change is not patched: write the report's `findings` to the pending findings now (§ Closing report), so a stopped build keeps them. When it reported no patches, `scope` attributed no change to it, and step 1 found no interrupted patch, go to step 7: no round and no temporary commit. When `scope` found edits no patch names, ask the same worker for a corrected report that justifies them as patches, without redoing the work. A review worker that fails for good, in this step or in a counters continuation (a dead worker, a `failed` report, or a report still invalid after one return), ends the build: **undo the stage** (run `scope` with no claim for the failed turn, then `restore` the paths this stage's `scope` calls accepted to their pre-stage content; a patch of step 1 that no call accepted stays for the rerun, and `restore-uncertain` restores nothing and is named in the report), emit no `expert_checkpoint`, and stop as step 3 of the final verification does, with no final commit and no publication (E8).
3. Relay the patches to the code owner as **one list**, one entry per patch with its identifier, paths, and justification, plus the product paths and the stage diff command `git diff <build_head> -- <product>`: to the expert (§ Expert procedures, patch answers) or to the implementer (`sai/commands/implement/review-patch-list.md` § Patch list). The owner answers each `<identifier>: accept|retire — <reason>`, and undoes each retired patch by editing the file. When the implementer fails for good as code owner in this stage, undo the stage and stop as step 2 does (E13).
4. When the owner retired a patch, relay every retirement to the review worker as a `counters` continuation; it answers each one it disputes with an argument and changes no file. Relay the counters to the owner (§ Expert procedures, counters; `review-patch-list.md` § Counter-arguments for the implementer). That is one counter-argument round; the next round relays the retirements the owner kept. At most three counter-argument rounds run, and a round with no dispute ends the loop. The owner has the last word.
5. Under `ask`, apply § Decision when a dispute is still open.
6. When the stage closed with changes, make its temporary commit through `checkpoint` as the expert stage's step 8 does, with the subject `chore(build): temporary commit of review stage`, and emit `build_head`.
7. Emit `expert_checkpoint`: `review` when the expert stage never ran in this build, and `done` when it did, also when its expert failed (E7) or this rerun holds `no` over a recorded `expert`.

## Expert procedures

The expert reads no SAI file, so each continuation carries its procedure as message text. In every one, the expert writes only the product, undoes by editing, lists in `findings` the corrections it made in that pass (possibly none), and answers per entry in `summary`:

- **Feedback round.** The build worker's answers. Read the stage diff again, keep or undo each rejected change, and give the reason in `summary`.
- **Patch answers.** The review worker's patches. Answer each `<identifier>: accept|retire — <reason>` in `summary`, and undo each retired patch by editing the file.
- **Counters.** The review worker's arguments against retirements. Keep each retirement or reverse it, with a reason; a reversed retirement restores the patch by editing the file.
- **Verification failure.** The failing output of the final verification, as an ordered list, and the proof tool path, directory, approval and check ids of the failed tests. Correct what lies inside the product; a failure that needs a path outside it is a finding without a correction. After your last edit, run each named check with `node <proof tool path> run --dir <dir> --approval <digest> --check <id>` and copy each receipt it prints, unchanged, into `verification_receipts`.
- **Undo list.** The paths the attribution found outside the product, or the changes the user reverted (§ Decision). Undo each change by editing the file.

When the implementer is the code owner, the last four apply through `sai/commands/implement/review-patch-list.md`: the message names the procedure, and the build worker loads the card itself.

## Decision

- `auto`: the code owner and the review worker decide alone; the coordinator asks nothing.
- `ask`: after the last round of a stage, only when a disagreement is left, ask once through the native picker (`AskUserQuestion` on Claude Code, `question` on opencode): keep or revert the disputed changes of that stage. A revert, a cancelled or a dismissed question goes back to the code owner, which undoes only the disputed changes by editing the files; the agreed changes stay.
- `no`: no expert stage runs and no question is asked (E12); the review stage runs with the implementer as owner, and its disagreements are reported.

## Closing report

Report each stage: the rounds it ran, each accepted and rejected change with its reason, each adopted path, each retired and countered justification, the code owner of the review stage, the temporary commit it made (its hash, or none), every out-of-product change the owner undid, every `unknown` path left in place uncommitted, every finding of the review worker, and a missing or invalid report. Disagreements the code owner decided stay recorded here. An empty product reports `no stage ran: no product change` alone. Under `/sai-build`, the findings of the review worker and the disagreements a stage leaves open are pending findings of the build: before the stage emits its `expert_checkpoint`, write them to `pending-findings.md` in the build directory, each with its identifier, its title (the issue), and its reason (its location and what it needs). A review stage that runs again replaces the entries an earlier one wrote and keeps the rest.

# `/sai-build` expert stages

Run this only when the answer is `auto` or `ask`, after segment 1 completed and before the final verification of `sai/commands/build/coordinator.md`. It has two stages, each followed by one local temporary commit that the coordinator makes after the stage's feedback rounds have closed:

1. **Expert stage**: the expert takes over the whole build and corrects the code; the build worker answers each change.
2. **Review stage** (after the expert stage closed): the review worker reviews the expert's diff from the pre-expert head and patches it; the expert answers each justification.

Skip both stages when the run state holds `expert_checkpoint` `done` or `skipped` (a retried build whose stages closed): the run goes on to the final verification. A run that holds `expert` (a retry interrupted between the stages) skips the expert stage and runs the review stage.

## Diff and paths

- **Run base and build state.** `base_sha`, `build_head`, the build directory with its `baseline-dirty.txt`, and the `plan-git.js` calls are the ones `sai/commands/build/coordinator.md` § Build state records. The previous temporary commit is the recorded `build_head`: the build commit after segment 1, then each stage's temporary commit.
- **Product.** Fixed once, when the stages open: the files the build committed against the run base (`git diff --name-only <base_sha> <build_head>`), minus the baseline-dirty paths, everything under `openspec/`, `SAI_LEARNINGS.md`, and the test paths that `tasks.md` records. Write it to `product.txt` in the build directory, one path per line, when that file is absent; the stages and the correction rounds of the final verification reuse it, and a correction round that finds it absent computes it the same way. It is the allowed write path set of the expert and of the review worker.
- **Empty product.** When the product is empty, no stage runs: emit `expert_checkpoint` `skipped`, create no expert, build worker relay, review worker or `review_base`, dispose the kept build worker at once, and report `no stage ran: no product change`.
- **Review base.** When the product is not empty and the run holds no `review_base`, emit `review_base` with the current `build_head`. It is never overwritten before `build_reset`, so the review stage of a retry still reviews every change of the expert stage.
- **Reads.** The expert's first pass reads the whole build from the run base. Every later read of a stage, the expert's later passes and every relay to the build worker included, is the diff from the previous temporary commit to the working tree: `git diff <build_head> -- <product>` plus the untracked files of the product; the review worker reads from `review_base` (§ Review stage). A change its owner retracts is undone by editing the file, never by a git restore.
- **Attribution.** Run `snapshot --preserve-file <build directory>/product.txt` before every expert pass, review-worker turn, and correction round of the final verification, adding `--keep-preserved` after the first turn of a stage or of the rounds. After its accepted report run `scope --snapshot <token> --paths-file <build directory>/product.txt --changes-file <claims> --adopt-unreported --admit-new`, where the claims are the `paths` of the expert's findings or of the review worker's patches. `in_scope` and `adopted` paths are the stage's accepted paths; note each adopted one. `admitted` paths joined `product.txt`. Every other `out_of_scope` path goes back to the expert, which undoes that change by editing the file, and the closing report names it. `unknown` paths are neither undone nor committed: the closing report names them, and the run goes on. A refusal or a tool error ends the pass like a failed report.

## Workers

- **Report directory.** Open one for the stages with `subagent-reports.js open` and keep it until the final verification ends; the build worker and the review worker save their reports there. The expert keeps the report directory of its own creation (`sai/policies/expert.md` § Worker pass, step 1). Close each directory when its last worker is disposed.
- **Build worker.** The GREEN worker of segment 1, which the implement Close leaves alive when this stage runs next. Segment 1 has already removed its run directory and closed its report directory, so the first relay message opens with the line `--report-dir <stages report directory>` and names the build directory as its scratch folder. When segment 1 created no GREEN worker (a resumed run whose tasks were already done) or the kept one no longer answers, Fetch? `@sai/orchestration/workers/bindings/green-worker.md` and create one through its cycle, with the first relay and a hand-over summary as its creation message. Receive its answers with `subagent-reports.js receive --kind terminal --command implement`.
- **Review worker.** Fetch? `@sai/orchestration/workers/bindings/review-worker.md` and create `sai-4-review-worker` through its cycle, with the task message of § Review stage step 1 as its creation message. Receive its reports with `subagent-reports.js receive --kind terminal --command build-review`.
- **Expert.** The same `sai-expert-worker` serves both stages and the correction rounds of the final verification. Create it on first need, in whichever stage or correction round that is: Fetch? `@sai/policies/expert.md` and follow its § Worker pass with the brief of § Expert stage step 1. Receive its reports with `subagent-reports.js receive --kind terminal --command expert`. An undelivered report is recovered as `worker-report-receiver.md` § Undelivered reports says, never by repeating the work; a report still missing after that recovery, one that stays invalid after the single return of `expert.md` § Worker pass, or a `failed` report is a failed pass here (§ Expert stage step 2).
- **Dispose.** As `@sai/policies/worker-lifecycle.md` says, in every outcome: the build worker when the expert stage closes, the review worker when the review stage closes, and the expert when the final verification ends.

## Expert stage

1. Create the expert (§ Workers), after the pass's `snapshot`. Its brief: mode `mutations`, the product as `Product:`, the product plus any necessary new production file in a non-root directory that already holds a product file (named in the finding's `paths`) as `Allowed write paths:`, `proposal.md`, `specs/`, `design.md`, and `tasks.md` as `Approved scope:`, the build directory as `Scratch folder:`, and as `Procedure:` the mutations procedure of `sai/commands/expert/brief.md` followed by the build procedures of § Expert procedures below.
2. Receive its report. Its findings with `paths` are its changes. A failed pass (§ Workers) costs one line in the closing report and closes the stage with no further round and no temporary commit: run `scope` with no claim for that pass, then `restore` the stage's accepted paths and that scope's `in_scope` paths to their pre-stage content. `restore-uncertain` restores nothing: stop the run as a refusal does, emitting no `expert_checkpoint`.
3. Run the attribution.
4. Relay the changes to the build worker as **one expert-change list** (`sai/commands/implement/green-worker.md` § Expert-change list): one entry per change with its identifier and paths, the stage diff command `git diff <build_head> -- <product>`, the change name, and the report name. The build worker answers each entry `<identifier>: accept|reject — <reason>` in `summary` and adds no change of its own. A rejected change is left as the expert made it.
5. Continue the same expert with the build worker's answers (§ Expert procedures, feedback round), then repeat from step 2. At most three feedback rounds run. After the third, the expert's version stands.
6. When a pass changes no file, no further round runs. The stage makes no temporary commit only when no pass of it changed a file; changes of earlier passes get step 8's commit.
7. Under `ask`, apply § Decision when a rejection is still open.
8. When the stage closed with changes, make its temporary commit: write the stage's accepted paths to `stage-paths.txt` in the build directory and run `checkpoint --paths-file <that file> --message "chore(build): temporary commit of expert stage"`. On `committed`, emit `build_head` with its commit (§ Build state of the coordinator). No push.
9. Under `/sai-build`, whenever the stage closes (after step 8, after a pass that changed nothing, or after a restored failed pass), emit `expert_checkpoint` `expert`.

## Review stage

1. Take the turn's `snapshot`, then send the review worker one task message (its creation message when none is alive): the line `--report-dir <stages report directory>`, then the brief `mode: patch`, the change name, the review base (`review_base`) as the commit it diffs from, so it reads the expert stage's changes and its own patches, the product paths, the change artifacts (`proposal.md`, `specs/`, `design.md`, `tasks.md`), and the build directory as scratch folder. It follows `sai/commands/review/worker.md` § Build patch mode: its patches stay in the working tree, and it commits nothing.
2. Receive its report and run the attribution. When it reported no patches and `scope` attributed no change to it, the stage closes at once: no round and no temporary commit. When `scope` found edits no patch names, ask the same worker for a corrected report that justifies them as patches, without redoing the work.
3. Relay the patches to the expert (§ Workers creates it when none is alive) as **one list**, one entry per patch with its identifier, paths, and justification (§ Expert procedures, patch answers).
4. When the expert retired a patch, relay every retirement to the review worker as a `counters` continuation; it answers each one it disputes with an argument and changes no file. Relay the counters to the expert (§ Expert procedures, counters). That is one counter-argument round; the next round relays the retirements the expert kept. At most three counter-argument rounds run, and a round with no dispute ends the loop. The expert's decision stands.
5. Under `ask`, apply § Decision when a dispute is still open.
6. When the stage closed with changes, make its temporary commit through `checkpoint` as the expert stage's step 8 does, with the subject `chore(build): temporary commit of review stage`, and emit `build_head`.
7. Emit `expert_checkpoint` with `done`: the stages are handled, so a retried build goes straight to its final verification.

## Expert procedures

The expert reads no SAI file, so each continuation carries its procedure as message text. In every one, the expert writes only the product, undoes by editing, lists in `findings` the corrections it made in that pass (possibly none), and answers per entry in `summary`:

- **Feedback round.** The build worker's answers. Read the stage diff again, keep or undo each rejected change, and give the reason in `summary`.
- **Patch answers.** The review worker's patches. Answer each `<identifier>: accept|retire — <reason>` in `summary`, and undo each retired patch by editing the file.
- **Counters.** The review worker's arguments against retirements. Keep each retirement or reverse it, with a reason; a reversed retirement restores the patch by editing the file.
- **Verification failure.** The failing output of the final verification, as an ordered list, and the proof tool path, directory, approval and check ids of the failed tests. Correct what lies inside the product; a failure that needs a path outside it is a finding without a correction. After your last edit, run each named check with `node <proof tool path> run --dir <dir> --approval <digest> --check <id>` and copy each receipt it prints, unchanged, into `verification_receipts`.
- **Out of product.** The paths the attribution found outside the product. Undo each change by editing the file.

## Decision

- `auto`: the expert and the review worker decide alone; the coordinator asks nothing.
- `ask`: after the last round of a stage, only when a disagreement is left, ask once through the native picker (`AskUserQuestion` on Claude Code, `question` on opencode): keep or revert the disputed changes of that stage. A revert, a cancelled or a dismissed question goes back to the expert, which undoes only the disputed changes by editing the files; the agreed changes stay.
- `no`: no stage runs; the build goes straight to the final verification.

## Closing report

Report each stage: the rounds it ran, each accepted and rejected change with its reason, each adopted path, each retired and countered justification, the temporary commit it made (its hash, or none), every out-of-product change the expert undid, every `unknown` path left in place uncommitted, and a missing or invalid report. Disagreements the expert decided stay recorded here. An empty product reports `no stage ran: no product change` alone.

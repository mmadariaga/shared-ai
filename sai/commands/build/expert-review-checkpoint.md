# `/sai-build` expert review stages

Run this only when the answer is `auto` or `ask`, after segment 1 completed and before the final verification of `sai/commands/build/coordinator.md`. It has two stages, each followed by one local temporary commit that the coordinator makes after the stage's feedback rounds have closed:

1. **Expert stage**: the expert reviews the whole build and modifies the code; the build worker answers each change.
2. **Review stage** (after the expert stage closed): the review worker reviews the expert's diff and patches it; the expert answers each justification.

Skip both stages when the run state already holds `expert_review_checkpoint` (a retried build whose stages closed): the run goes on to the final verification.

## Diff and paths

- **Run base and build state.** `base_sha`, `build_head`, and the build directory with its `baseline-dirty.txt` are the ones `sai/commands/build/coordinator.md` § Build state records. The previous temporary commit is the recorded `build_head`: the build commit after segment 1, then each stage's temporary commit.
- **Product.** The files the build changed against the run base (`git diff --name-only <base_sha>` plus `git ls-files --others --exclude-standard`), minus the baseline-dirty paths, everything under `openspec/`, `SAI_LEARNINGS.md`, and the test paths that `tasks.md` records. It is the allowed write path set of the expert and of the review worker.
- **Reads.** The expert's first pass reads the whole build from the run base. Every later read of a stage, the expert's later passes and every relay to the build worker or the review worker included, is the diff from the previous temporary commit to the working tree: `git diff <build_head> -- <product>` plus the untracked files of the product. No snapshot and no `review-delta.js` tool are used. A change its owner retracts is undone by editing the file, never by a git restore.
- **Out-of-product check.** After every expert pass, every review-worker report, and every correction round of the final verification, read `git diff --name-only <build_head>` and `git ls-files --others --exclude-standard`, minus the baseline-dirty paths. Every path outside the product goes back to the expert, which undoes that change by editing the file; the closing report names it.

## Workers

- **Report directory.** Open one for the stages with `transfer.js open` and keep it until the final verification ends; the build worker and the review worker save their reports there. The expert keeps the report directory of its own creation (`sai/policies/adversarial-expert-review.md` § The checkpoint, step 2). Close each directory when its last worker is disposed.
- **Build worker.** The GREEN worker of segment 1, which the implement Close leaves alive under this answer. Segment 1 has already removed its run directory and closed its report directory, so the first relay message opens with the line `--report-dir <stages report directory>` and names the build directory as its scratch folder. When segment 1 created no GREEN worker (a resumed run whose tasks were already done) or the kept one no longer answers, create one through `@sai/orchestration/workers/bindings/green-worker.md` with the ready handshake, and send a hand-over summary with the first relay. Receive its answers with `transfer.js receive --kind terminal --command implement`.
- **Review worker.** Fetch? `@sai/orchestration/workers/bindings/review-worker.md` and create `sai-4-review-worker` with the ready handshake. Receive its reports with `transfer.js receive --kind terminal --command build-review`.
- **Expert.** The same `sai-adversarial-expert-review-worker` serves both stages and the correction rounds of the final verification. Receive its reports with `transfer.js receive --kind terminal --command adversarial-expert-review`.
- **Dispose.** As `@sai/policies/worker-lifecycle.md` says, in every outcome: the build worker when the expert stage closes, the review worker when the review stage closes, and the expert when the final verification ends.

## Expert stage

1. Create the expert as `sai/policies/adversarial-expert-review.md` § Build review says. Its brief: mode `mutations`, the product as `Product:` and as `Allowed write paths:`, `proposal.md`, `specs/`, `design.md`, and `tasks.md` as `Approved scope:`, the build directory as `Scratch folder:`, and as `Procedure:` the mutations procedure of `sai/commands/adversarial-expert-review/brief.md` followed by the build procedures of § Expert procedures below.
2. Receive its report. Its findings with `paths` are its changes. A missing, invalid, or failed report costs one line in the closing report and closes the stage with no further round and no temporary commit: bring back every path of the out-of-product check's list that lies in the product, tracked paths with `git checkout <build_head> -- <paths>` and untracked ones by deletion, so no unreported change reaches a later commit. The baseline-dirty paths are never touched.
3. Run the out-of-product check.
4. Relay the changes to the build worker as **one expert-change list** (`sai/commands/implement/green-worker.md` § Expert-change list): one entry per change with its identifier and paths, the stage diff command `git diff <build_head> -- <product>`, the change name, the test command of segment 1, and the report name. The build worker answers each entry `<identifier>: accept|reject — <reason>` in `summary` and adds no change of its own. A rejected change is left as the expert made it.
5. Continue the same expert with the build worker's answers (§ Expert procedures, feedback round), then repeat from step 2. At most three feedback rounds run. After the third, the expert's version stands.
6. When a pass changes no file, no further round runs. The stage makes no temporary commit only when no pass of it changed a file; changes of earlier passes get step 8's commit.
7. Under `ask`, apply § Decision when a rejection is still open.
8. When the stage closed with changes, make its temporary commit: `git add` the product paths the stage changed, untracked ones included, each checked with `git check-ignore -q` first, then `git commit -m "chore(build): temporary commit of expert stage" -- <paths>`. Emit `build_head` with the new `HEAD` (§ Build state of the coordinator). No push.

## Review stage

1. Send the review worker one task message: the line `--report-dir <stages report directory>`, then the brief `mode: patch`, the change name, the previous temporary commit (`build_head`), the product paths, the change artifacts (`proposal.md`, `specs/`, `design.md`, `tasks.md`), and the build directory as scratch folder. It follows `sai/commands/review/worker.md` § Build patch mode: its patches stay in the working tree, and it commits nothing.
2. Receive its report and run the out-of-product check. When the review worker reported no patches, the stage closes at once: no round and no temporary commit.
3. Relay the patches to the expert as **one list**, one entry per patch with its identifier, paths, and justification (§ Expert procedures, patch answers).
4. When the expert retired a patch, relay every retirement to the review worker as a `counters` continuation; it answers each one it disputes with an argument and changes no file. Relay the counters to the expert (§ Expert procedures, counters). That is one counter-argument round; the next round relays the retirements the expert kept. At most three counter-argument rounds run, and a round with no dispute ends the loop. The expert's decision stands.
5. Under `ask`, apply § Decision when a dispute is still open.
6. When the stage closed with changes, make its temporary commit as the expert stage's step 8 does, with the subject `chore(build): temporary commit of review stage`, and emit `build_head`.
7. Emit `expert_review_checkpoint` with `done`: the stages are handled, so a retried build goes straight to its final verification.

## Expert procedures

The expert reads no SAI file, so each continuation carries its procedure as message text. In every one, the expert writes only the product, undoes by editing, lists in `findings` the corrections it made in that pass (possibly none), and answers per entry in `summary`:

- **Feedback round.** The build worker's answers. Read the stage diff again, keep or undo each rejected change, and give the reason in `summary`.
- **Patch answers.** The review worker's patches. Answer each `<identifier>: accept|retire — <reason>` in `summary`, and undo each retired patch by editing the file.
- **Counters.** The review worker's arguments against retirements. Keep each retirement or reverse it, with a reason; a reversed retirement restores the patch by editing the file.
- **Verification failure.** The failing output of the final verification, as an ordered list. Correct what lies inside the product; a failure that needs a path outside it is a finding without a correction.
- **Out of product.** The paths the out-of-product check found. Undo each change by editing the file.

## Decision

- `auto`: the expert and the review worker decide alone; the coordinator asks nothing.
- `ask`: after the third round of a stage, the user decides with one question: keep or revert the open disagreement of that stage. A revert goes back to the expert, which undoes it by editing the file. The question is asked once per stage, and only when a disagreement is left.
- `no`: no stage runs; the build goes straight to the final verification.

## Closing report

Report each stage: the rounds it ran, each accepted and rejected change with its reason, each retired and countered justification, the temporary commit it made (its hash, or none), every out-of-product change the expert undid, and a missing or invalid report. Disagreements the expert decided stay recorded here.

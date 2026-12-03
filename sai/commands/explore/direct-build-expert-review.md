# Direct Build expert review

The expert reviewer owns the Direct Build product and its change artifacts after build and backfill, and before archive. The coordinator reviews nothing of its own: it supervises the contract, relays messages, runs the feedback rounds, and runs the final verification (E1).

## Worker and scope

Fetch? `@sai/orchestration/workers/bindings/adversarial-expert-review-worker.md` before creating `sai-adversarial-expert-review-worker`, and create it with the ready handshake and the slice's report directory. The same worker serves the whole stage and every continuation (E3). Its task message carries the `--report-dir` line and the brief of `sai/commands/adversarial-expert-review/brief.md`.

The worker writes only inside the run's paths (E10): the first-seen changed-path union of Step 1 (production files, deletions included) plus the change artifacts under `openspec/changes/{name}/`: `proposal.md`, `specs/**/*.md`, and `.openspec.yaml`. Tests, main specs, and the archive stay outside. On the no-specs route the product is the code alone; the generated drafts are not reviewed (E4).

## Review and feedback

1. **First review.** The expert reviews the whole product from `base_sha` (the Direct Build document is its only requirement source). It corrects code and artifacts directly in the working tree. A correction that needs a new test is reported without correction (E9).
2. **Diff check.** The coordinator reads the diff from the previous temporary commit to the working tree, and sends back any path outside the run's paths. The expert undoes that change by editing the file, never by `git restore`, and the closing report names it.
3. **Relay.** The coordinator sends the expert's changes to `sai-direct-build-worker` as one list, one entry per change with its paths. The build worker answers accept or reject for each change, with a reason, and adds no new change (I3).
4. **Next round.** A rejected change goes back to the expert, which keeps it with a reason or undoes it by editing. Each feedback loop runs at most three rounds, counted separately from the others (E2).
5. **Close.** When every change is accepted, or the third round ends, the loop closes. After the third round the expert's version stands. A disagreement that remains is recorded in the closing report (E2). Under `ask` the coordinator then asks the user one question through the native picker, keep or revert the expert's final corrections of the stage; a revert is sent to the expert as one finding listing those paths, which undoes them by editing the files, never by `git restore`. Under `auto` the expert decides alone.

The stage ends with its temporary commit (Step 6c) only when the expert changed a file.

## Final verification

The coordinator runs the final verification on the complete state (Step 6d). When it fails, the coordinator sends the failing output as an ordered finding list to the same expert, which corrects it under the same at-most-three-rounds limit. The build worker takes no part in these rounds. When verification still fails after the third round, the route stops before archive (E9).

## Report

The expert reports with the closed report of its brief: `findings` and `corrected_documents`. The coordinator records in the closing report the rounds used, each accepted and rejected change with its reason, every path reverted by the diff check, and any remaining disagreement.

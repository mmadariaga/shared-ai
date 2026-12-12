# Direct Build expert

The expert agent owns the Direct Build product and its change artifacts after build and backfill, and before archive. The coordinator reviews nothing of its own: it supervises the contract, relays messages, runs the feedback rounds, and runs the final verification (E1).

## Placement and record

The checkpoint sits at Step 6c, after the backfill execution of Step 6 and before the archive preparation of Step 7, in mutations mode. Step 6c reads only the answer resolved at Start (the recorded `expert_answer` on the explore route, the held answer in `/sai-direct-build`) and never the setting again. It creates no commit and no commit grant: the kept corrections stay in the working tree until the stage-two temporary commit after the feedback rounds close, and the final commit squashes it. The kept paths join the run's changed-path union before Step 7, so the archive plan and its commit carry them. Record the handled checkpoint as `expert_checkpoint` (`done`, or `skipped` when it ran nothing) in `direct-build-run@1` on the explore route and in the conversation for `/sai-direct-build`, which has no store and no resume.

## Worker and scope

Fetch? `@sai/orchestration/workers/bindings/expert-worker.md` before creating `sai-expert-worker`, and create it with the ready handshake and the slice's report directory. The same worker serves the whole stage and every continuation (E3). Its task message carries the `--report-dir` line and the brief of `sai/commands/expert/brief.md`.

The worker writes only inside the run's paths (E10): the first-seen changed-path union of Step 1 (production files and the test files the implementer created or modified, deletions included), the new test files the expert creates in the project's test locations, and the change artifacts under `openspec/changes/{name}/`: `proposal.md`, `specs/**/*.md`, and `.openspec.yaml`. Every other existing test file, main specs, and the archive stay outside. A new test file the coordinator keeps joins the first-seen changed-path union, so the temporary commit and the Step 7 archive plan own it. On the no-specs route the product is the code and its tests; the generated drafts stay outside it.

## Expert pass and feedback

1. **First pass.** The expert takes over the whole product from `base_sha` (the Direct Build document is its only requirement source) and corrects it. It corrects code and artifacts directly in the working tree. A correction that needs regression coverage extends a test of the union or adds a new test file.
2. **Diff check.** After every expert pass, in every round of this stage and of the final verification, the coordinator reads the diff from the previous temporary commit to the working tree, and sends back any path outside the run's paths. The expert undoes that change by editing the file, never by `git restore`, and the closing report names it.
   **Test check.** In the same pass, the coordinator checks every test file in that diff, new ones included, as contract supervision with no judgment of its own: each test path must be listed in the `paths` of a finding whose `correction` states the reason for the test change against the Direct Build document (an assertion the document made obsolete, a test that contradicts the document, or regression coverage for that finding's correction). A test path with no such finding is rejected: the expert undoes it by editing the file, never by `git restore`. This rejection spends no round, and the expert's last word after the third round does not override it. Whether a justified test change weakens the test is judged by the build worker in the relay, never by the coordinator. The closing report names each test change with its justification or its rejection.
3. **Relay.** The coordinator sends the expert's changes, with each test change's justification, to the SAME `sai-direct-build-worker`, kept alive since Step 5, as one expert-change list (`direct-build-worker.md` § Expert-change list), one entry per change with its paths. The build worker answers accept or reject for each change, with a reason, and adds no new change (I3).
4. **Next round.** A rejected change goes back to the expert, which keeps it with a reason or undoes it by editing. This loop runs at most three rounds, counted in `fix_rounds`; the final verification counts its own in `verify_rounds` (E2).
5. **Close.** When every change is accepted, or the third round ends, the loop closes. After the third round the expert's version stands. A disagreement that remains is recorded in the closing report (E2). Under `ask` the coordinator then asks the user one question through the native picker, keep or revert the expert's final corrections of the stage; a revert is sent to the expert as one finding listing those paths, which undoes them by editing the files, never by `git restore`. Under `auto` the expert decides alone.

The stage ends with its temporary commit (Step 6c) only when the expert changed a file.

## Final verification

The coordinator runs the final verification on the complete state (Step 6d). When it fails, the coordinator sends the failing output as an ordered finding list to the same expert, which corrects it in at most three rounds, under the same write paths, the same diff check, and the same test check. The build worker judges only the test changes of these rounds, through the same relay and the same accept-or-reject rule; it gets no other change. A failure the expert cannot correct inside its write paths (for example, one that needs a production file outside the union) is reported without correction and ends the rounds. When verification still fails after the last round, the route stops before archive (E9). Under `no` this stage never ran, so no expert exists: a failing check stops the route at once.

## Report

Receive each report with `transfer.js receive --kind terminal --command expert` before reading its fields. A completed mutations report carries `findings`, not `corrected_documents`. The coordinator records in the closing report the rounds used, each accepted and rejected change with its reason, every path reverted by the diff check, each test change with its justification or its rejection, and any remaining disagreement.

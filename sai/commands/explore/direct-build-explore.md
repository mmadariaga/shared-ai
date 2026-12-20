# Direct Build - explore route

Run the Direct Build card (`direct-build-coordinator.md`) as one slice of `/sai-explore`. This file adds only what that route has: the store and its resume, the document export, the backlog start, the change telemetry, the publication, and the slice transition; the card owns everything else. Done when the card's run has closed with every fact it recorded mirrored in `direct-build-run@1` (or a store failure was reported) and, after a clean close, the slice transition has run.

## Start

- **Start 1.** On `{intent: resume-direct-build}`, Fetch? `@sai/commands/explore/direct-build-resume.md` and follow it instead of the card's Start 1.
- **Start 2.** Use `--session <id> --change <change-name>` for both facade calls. On `auto_continue`, pass the chain's held expert answer to `prepare` as `--expert <answer>`.

## Store

Emit the run state to `direct-build-run@1` beside `explore-slice@1`, under the same session `<id>`, per `stage-machine.md`; `node <sai-state-path> --help direct-build-run@1` gives each event's fields and values. The facade emits `start`, the records of the report directory and the dirty baseline, the `base_sha` and `slice_snapshot` fields, `expert_answer`, and the `build-implement` checkpoint (`prepare`, `launch`), then the `route` field and the records of the transfer directory and the backfill report directory (`backfill-prepare`, `backfill-launch`), so none of them is emitted by hand. The card emits the rest right after it records its fact, before the next dispatch:
- `assignment` once the backlog assignment is settled (Step 1), and `record ref=worker` right after each worker is created (the implementer, and the backfill worker on the worker route); every other field where its step records it (`gate_rounds`, `temp_head`, `squash_from`, `full_suite_tree`, `verify_rounds`); `step` whenever `pending_step` changes;
- `expert_checkpoint` at Step 6c;
- `checkpoint` `backfill` when `Build/Implement` converges, and `archive` when Step 6d passes, with a `record` for each path as it appears;
- `order` before each execute order, `order-result` once its outcome is read, and `consume` for each confirmed commit;
- `attempt`, `escalate`, and `answer` for obstacles, and `close` when the run closes.

Exact forms of the calls this card spells:
- `node <sai-state-path> emit --note "record the backlog assignment" <id> direct-build-run@1 --set kind=assignment --set value=<done|skipped>`, and for n/a `--set kind=assignment --set-path value=n/a`;
- `node <sai-state-path> emit --note "record the implementer handle" <id> direct-build-run@1 --set kind=record --set ref=worker --set role=direct-build --set handle=<handle> --set reason=create`;
- `node <sai-state-path> emit --note "record the backfill handle" <id> direct-build-run@1 --set kind=record --set ref=worker --set role=backfill --set handle=<handle> --set reason=create`.

**Store failure.** Until `launch` (or, for the backfill worker, `backfill-launch`) succeeds, a failed store operation blocks creation: report the failure and retry with the same session and change. After creation, a failed write or an unreachable store prints one line naming the failure, and the run continues with its whole state in the conversation, without asking the user.

## Document provider

The card's first pair is `prepare`'s export, and the pair of Step 3 is `backfill-prepare`'s fresh export. Every later pair is a fresh export through the Block verb's worker delivery (Fetch? `@sai/policies/stage-machine-documents.md` before it): before each later dispatch that consumes the document, run `node <sai-state-path> block --note "export the change document" <id> <change-name> --export --harness <claude|opencode>` and send the returned `document_file` and `hash`. `BLOCK_NOT_FOUND` or `BLOCK_EXPORT_FAILED`, from `prepare` or from that export, is force majeure under the card's § Obstacles: dispatch nothing, and the options offer retrying the export and re-emitting the document with `--amend`.

## Steps

- **Step 1.** Before `launch`, unless this attempt already recorded `assignment`, Fetch? `@sai/commands/explore/steps/backlog-assignment.md` and complete it for this slice, `auto_continue` slices included. Confirm the emit succeeded; retry a failed emit, not the remote operation. `launch` and the `build-implement` checkpoint refuse (`assignment-pending`, `missing`) until that record exists.
- **Step 2b.** When `Build/Implement` converges, complete that route item (`pipeline-direct-build.md`).
- **Step 6d retry (I5).** A retry of a stop at `step-6d` resumes there with the stored `base_sha` and `temp_head`, treats a HEAD other than `temp_head` as force majeure, emits `verify_rounds` `0`, and creates a new expert, and a new implementer when the old handle no longer answers, with the hand-over of the card's § Obstacles.

## Close

Run these in order before the card's terminal report:

1. **Change telemetry.** After the archive worker's clean `completed` and before the card's **Final commit**, Fetch? `@sai/policies/change-telemetry.md` and follow its Direct Build entry; its outcome changes neither the route outcome nor the transition.
2. **Publication.** After the final commit and its closing footer are confirmed, read the answer: `node <sai-state-path> emit --note "read the publication answer" <id> explore-slice@1 --set intent=publication` returns the run view, whose `publication` is the answer and whose `publish_pr_as_draft` and `pending_other` give the request state. Only on `yes`, Fetch? `@sai/commands/build/publication.md` and follow it with the archived change's name, the plan's `closing_line`, and that `publish_pr_as_draft`: the recorded answer is its held confirmation, so nothing is asked. Its failures and refusals are reported and never stop the slice, the transition, or the chain.
3. **Slice transition.** Only after the archive worker's clean `completed` and the confirmed final commit, apply the slice transition of `pipeline-direct-build.md`.

In the report's **What you need to know**, state the publication outcome: the request URL and the state it was published in (ready for review, or a draft with the `pending_other` count; when the last slice could not mark it ready, that it stays a draft, why, and that it can be marked ready by hand); the reason when a `yes` publication was skipped, refused, or incomplete, with any confirmed push; and `Nothing was pushed.` otherwise.

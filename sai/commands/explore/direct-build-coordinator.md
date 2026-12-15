# Direct Build - Unattended coordinator

Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/test-execution.md` and follow it for every run and classification of project tests (Steps 2b and 6d).
Fetch `@sai/policies/command-execution.md` and follow it exactly.
Fetch `@sai/policies/no-commit-guard.md` and follow it exactly.
Fetch `@sai/policies/worker-report-transport.md` and follow its receiver side for every implementation, backfill, and archive report.

You gain no direct write tool: every repository mutation of the run is a session-shell command that this card or a policy it loads names, at the point where it names it, and nowhere else. The workers' write scopes are their own cards'.

You are the session that loaded this card: the driver of the run and its only user-facing voice. The caller is the card's document provider (§ Document provider), and the invocation's `arguments_value` carries its first document pair:

```text
--document-file <absolute path>
--document-hash <sha256>
```

## Goal

Turn the change document of the slice into implemented, reviewed code, backfilled specs, an archived change, and one final local commit, in one session and with no human in the loop except for force majeure. Done when the archive worker's execute order returned a clean `completed` result and the final commit is confirmed, or when a stop was reported. The caller's start (the route selection, or the `/sai-direct-build` invocation) consents to the delegated writes and pre-authorizes this slice's local commits: one temporary commit per stage (**Temporary commits**) and the final commit that squashes them (**Final commit**), whose message only the **Closing footer** may amend. Never push, except the one publication that a recorded `yes` answer authorizes at Close (**Publication**); an answer of `no`, no answer, or a caller that supplies none pushes nothing.

Each worker's last use is: the implementer and the expert agent when Step 6d ends, the backfill worker (worker route) when Step 6 completes, and the archive worker once the final commit exists, because it also authors the final message.

## Start

1. On a new slice, start at Step 1 with every counter and attempt at zero. On `{intent: resume-direct-build}`, Fetch? `@sai/commands/explore/direct-build-resume.md` and follow it instead.
2. Unless the caller already verified this pair, run `change-document.js verify-file` on it (`issue-format.md` § Change document (Transport)); a failure is force majeure (§ Obstacles).
3. Fetch? `@sai/policies/worker-report-receiver.md`, then open the report directory (its § Receiver boundary) and the run directory with `node <tool-path> mkdtemp --harness <claude|opencode> --prefix direct-build-{name}-` (`temp-root.js`); an `ok: false` stops before any dispatch with its verbatim `error`. The watches of this route's workers use one writable-paths file per role in the run directory: the implementer's from `change-document.js watch-paths` with the scratch folder `<run directory>/scratch-implementer`, reused for every relaunch and a replacement implementer; the backfill worker's transfer directory; and `[]` for the archive worker, whose watch starts at Step 8.
3b. Resolve the expert agent answer once, before the implementer exists: reuse a held answer (the run state's `expert_answer`, the chain's answer on a slice started by `auto_continue`, or the caller's, such as `/sai-direct-build` Start step 5), else read `expert.build` with `node <tool-path> get expert.build --json --cwd <project-root>` (`project-settings.js`), printing its `warnings` verbatim and one line naming its value when it answers, else Fetch? `@sai/policies/expert.md` and ask its § The Start question. On the explore route, emit it with `--set kind=expert_answer --set value=<no|auto|ask>`.
4. Fetch `@sai/orchestration/workers/bindings/direct-build-worker.md`. The implementer is created at Step 1, after its guard snapshot.

## Run state

Keep every value a step names (its references, paths, counters, attempts, and `pending_step`) until the slice ends: it is the single authority for resumption. On the explore route the store mirrors its identifiers and paths (**Store**); on `/sai-direct-build`, and on the explore route after a store failure, the conversation holds all of it.

**Store.** On the explore route, emit the run state to `direct-build-run@1` beside `explore-slice@1`, under the same session `<id>`, per `stage-machine.md`; `node <sai-state-path> --help direct-build-run@1` gives each event's fields and values. Emit each event right after its fact, before the next dispatch:
- `start` at Start 3, then a `record` for every path as it appears (the report directory first) and for every worker handle;
- `field` for `base_sha` and `slice_snapshot` at Step 1, `route` at Step 3, and every other field where its step sets it; `step` whenever `pending_step` changes;
- `expert_answer` at Start 3b and `expert_checkpoint` at Step 6c;
- `checkpoint` `build-implement` once Step 1's references are stored, `backfill` when `Build/Implement` converges, and `archive` when Step 6d passes;
- `order` before each execute order, `order-result` once its outcome is read, and `consume` for each confirmed commit;
- `attempt`, `escalate`, and `answer` for obstacles, and `close` when the run closes.

**Store failure.** This route declares its own fallback to `stage-machine.md` § Degraded mode: a failed write or an unreachable store prints one line naming the failure, and the run continues with its whole state in the conversation, without asking the user.

## The run

**No-commit guard windows.** Every worker stretch runs inside a window of `no-commit-guard.md`: (1) the implementer window, opened at the Step 1 snapshot, whose head is both `base_sha` and its `guard_base` (a later guard snapshot replaces only `guard_base`, never `base_sha` or `slice_snapshot`), verified when the Step 2b gate is green, skipped, or stops; (2) on the worker route, the backfill window, opened after the Step 3 staging and before the prepare dispatch, verified when Step 6 returns clean; (3) the expert windows of Step 6c, verified when its loop closes, and of Step 6d, verified before the Step 7 plan; (4) the archive window of the Step 8 execute order; and (5) the window of the final message's stretch. Every commit is a coordinator git mutation between windows.

**Document provider.** Before each dispatch that consumes the document (Step 1 and Step 3, a retry or a replacement included), take a fresh pair from the provider and send it as `--document-file` and `--document-hash`, never inline text (`issue-format.md` § Change document (Transport)): explore exports it with `node <sai-state-path> block --note "export the change document" <id> <change-name> --export --harness <claude|opencode>` and sends the returned `document_file` and `hash`; another caller's verified pair serves every dispatch.

1. **Implement** — On the explore route, Fetch? `@sai/policies/backlog-implementation-start.md` and complete it for this slice before the dispatch. Fetch `@sai/policies/slice-path-scope.md` and take its initial snapshot as `slice_snapshot`; run the guard's `snapshot` and keep its head as `base_sha`; write `git status --porcelain` to `baseline-dirty.txt` in the run directory (the dirty git state, which is not the run's). Then create the implementer through its binding's cycle, with a creation message of exactly these lines and no other context: `--report-dir <dir>`, `--direct-build`, `--document-file <path>`, `--document-hash <hash>`, `Scratch folder: <path>`. Union the returned `changed_files` first-seen.

2b. **Suite gate** — mandatory on the full route, a substep of `Build/Implement`: run the tests as `test-execution.md` says, never the full suite, which Step 6d runs. The indicated tests are the test files the implementer created or modified; the changed paths are the first-seen union plus every path `git status --porcelain` shows beyond the dirty git state, computed again at every round; `--base` and the classification base are `base_sha`, with `--paths-file` of those paths. Its `test-command` obstacle and a `restore` that answers `failed` are obstacles of `step-2b`.
   - **Gate round.** When new failures remain, continue THE SAME implementer with them as an ordered finding list, run the gate again, and emit `gate_rounds`; a test that passed in an earlier run of this gate is new without the base check. Record every test file it touched for `Verification`. The gate rounds are `step-2b`'s attempts.
   - **Stop.** New failures after the third round, or a spent `step-2b` budget, stop the route: run no later step, verify guard window 1, leave the changes unstaged, and escalate with the stopped terminal report (What you need to know states that the run is incomplete; Execution details lists the red tests). A retry runs the gate afresh.

   When the gate is green or skipped, `Build/Implement` converges: record the changed-path evidence, emit the `backfill` checkpoint, and complete that route item (`pipeline-direct-build.md`).

3. **Sibling backfill preparation** — Stage exactly the implementer's owned paths (path-scoped `git add`, in the session shell) and open the transfer directory with `node <transfer-path> open --note "open the transfer directory" --harness <claude|opencode>`, kept through archive (exit 2 stops the route with the verbatim error). Then run `node <tool-path> compose --document-file <path> --document-hash <hash> --change-name <name> --transfer-dir <dir> --cwd <project-root>` (`backfill-no-specs.js`), adding `--backlog-origin` only to carry the valid `backlog_origin` of an existing change's `.openspec.yaml`; a compose error is an obstacle of `step-3`.
   - **No-specs route** (`eligible: true`): its `draft_references` are the draft set and its `warnings` are notices; no backfill worker, window, or prepare dispatch exists.
   - **Worker route** (any other answer): Fetch? `@sai/orchestration/workers/bindings/backfill-worker.md` and create the worker through its cycle; its creation message holds `--report-dir <dir>`, `--transfer-dir <dir>`, `--direct-build-prepare`, `--document-file <path>`, `--document-hash <hash>`, and `--fast-track --staged`, one per line. Answer each interview ask from the document, the staged diff, and `base_sha` when they ground it, and escalate any other ask unchanged.

4. **Spec review** — Fetch? `@sai/policies/backfill-draft-validation.md` and run its `validate` on the complete draft set; on the worker route also Fetch? `@sai/policies/scenario-preservation.md` and apply its receiver boundary. Fetch? `@sai/policies/issue-origin-preservation.md` and compare the draft's `backlog_origin` with the document's origin; a lost or unverifiable origin warns without blocking. Keep the accepted fingerprint and the references. A failure goes back to the same worker as a corrected-result request on the worker route; on the no-specs route, where the tool would repeat its output, it is an obstacle of `step-4`. The expert stage (Step 6c) reviews the content.

5. **ADR/DDR pass** — Fetch? `@sai/policies/adr-ddr-criteria.md` and run its routing test over the document's Decisions, offering no choice. When a decision resolves to `adr` or `ddr`, Fetch? `@sai/policies/decision-record-creation.md`, prepare its Direct Build order, and continue THE SAME implementer with exactly that order; otherwise order nothing.

6. **Backfill execution** — On the no-specs route nothing is written here: the archive worker writes the drafts at Step 8. On the worker route, run the fingerprint `check` of `backfill-draft-validation.md`, take the `order_snapshot`, build the order with `node <tool-path> order --input-file <path>` (`validate-backfill-drafts.js`; the input holds the change name, the accepted fingerprint, the validated `draft_references`, and the worker's latest `prepared_references`), and continue THE SAME backfill worker with exactly its output: that continuation authorizes its writes. An order the tool refuses is an obstacle of `step-6`. When the order returns clean, or right after Step 5 on the no-specs route, make the stage-one temporary commit (**Temporary commits**) and continue to Step 6c.

6c. **Expert agent** — When the run state already holds `expert_checkpoint`, skip this step. With the answer `no`, record `expert_checkpoint` `skipped`; otherwise Fetch? `@sai/commands/explore/direct-build-expert.md`, follow it, and record `done` once its loop has closed. When the expert changed a file, make the stage-two temporary commit (**Temporary commits**), unless that grant is already consumed: then the corrections stay in the working tree for Step 6d and the final commit.

6d. **Final verification** — On every route, on the complete state: run the tests `test-select.js` selects for the changed paths (the first-seen union plus every path `git status --porcelain` shows), with `--base <base_sha>`, then the final verification of `test-execution.md`, whose recorded tree is the run state's `full_suite_tree`; when an artifact changed, also run `openspec validate <change-name>` and `node <tool-path> <change-name>` (`check-delta-headers.js`). A failing check goes to the expert under `direct-build-expert.md` § Final verification, counted in `verify_rounds`. A stop runs no archive and no final commit, leaves the temporary commits on the branch unsquashed, and names them and the failing check in the report. A retry (I5) resumes at `step-6d` with the stored `base_sha` and `temp_head`, treats a HEAD other than `temp_head` as force majeure, emits `verify_rounds` `0`, and creates a new expert, and a new implementer when the old handle no longer answers, with the hand-over of Obstacles. When every check passes, emit the `archive` checkpoint and let `Backfill` converge; the corrections stay in the working tree for the final commit.

**Temporary commits.** A stage's temporary commit stages exactly the run's owned paths, path-scoped (never `-A`, `.`, or `-f`): the implementer's union with the ADR/DDR records, the backfill draft destinations, and the expert's kept new test files, never a path of the dirty git state. Commit them with the subject `wip(direct-build): {stage} of {name}`, emit `temp_head`, and `consume` the stage's grant (`stage-one-commit` or `stage-two-commit`). Only the final commit squashes a temporary commit; nothing amends it.

7. **Archive preparation** — Write the path file (the first-seen union, deletions included, with the expert's kept new test files, one repository-relative path per line) in the run directory and run `node <tool-path> plan <change-name> --json --cwd <project-root> --implementer-paths-file <path>` (`archive-plan.js`), adding `--drafts-dir <transfer directory>` on the no-specs route. A path set missing from run state stops the route and escalates; never rebuild it from the git index. Exit 1 is a planned stop: print its `summary` verbatim and stop with no dispatch or mutation. Exit 2 is an obstacle of `step-7`. Print its `report_lines` as notices, write the plan JSON to `<run directory>/archive-plan.json`, and record it as `evidence`.

7b. **Coverage check** — Run the `verify` check of `slice-path-scope.md` § Commit coverage with `slice_snapshot`, the slice paths of Step 8, and the plan's `covering_paths`. A non-empty `uncovered` sends no order: compute the plan again, spending one `step-7` attempt each time.

8. **Archive execution** — Right before the order, run `node <tool-path> order <change-name> --implementer-paths-file <path> --json --cwd <project-root>` (`archive-plan.js`); on the no-specs route, once the fingerprint `check` of `backfill-draft-validation.md` holds, add `--drafts-input <file>` (the Step 6 order input plus `transfer_dir`, with the compose output as both `draft_references` and `prepared_references`). It computes the plan again: exit 1 and exit 2 are as at Step 7, the JSON's `order` field is the order, and a `plan_fingerprint` that differs from Step 7's repeats Step 7b on the new plan. The slice paths are the implementer's union, the backfill-written draft paths, and the plan's archive destination and synced main specs. Take the `order_snapshot`, with the two draft destinations among its targets on the no-specs route, then Fetch `@sai/orchestration/workers/bindings/archive-worker.md`, create the archive worker with it, with `--report-dir <dir>` and exactly that order as its creation message. A clean `completed` makes `Archive` converge and consumes the order.

**Final commit.** After Step 8 converges and the telemetry file is staged (or its collection was skipped or does not apply), make the one final commit yourself, outside every worker window:
1. Record HEAD as `squash_from` and check that it equals `temp_head` (or `base_sha` when no temporary commit was made); a HEAD that moved stops the squash and is reported.
2. Set the foreign index entries aside under `@sai/policies/foreign-index-preservation.md`, with the owned paths as the union of every temporary commit's paths and the archive worker's staged paths.
3. Run `git reset --soft <base_sha>`.
4. Have the SAME archive worker author the message, in window (5): `--archive-commit-message` with the plan's `commit_body_lines` and `closing_line`, over `git diff --cached`, under `@sai/policies/commit-rules.md`.
5. Commit it with `git commit -F -`, consume the `final-commit` grant, then restore the foreign entries. A commit that fails leaves the temporary commits and the index as they are, is reported with `squash_from`, and stops the run before publication.

**Closing footer.** When the plan JSON carries a `closing_line`, run `node <tool-path> footer --commit HEAD --closing-line "<closing_line>" --output <run directory>/archive-commit-message.txt --amend --json` (`archive-plan.js`). `present` and `amended` accept the commit (report an amendment with its short SHA); `failed` stops the run before publication and escalates, leaving the commit as it is. After `Archive` converged, a missing plan file or `closing_line` is a missing verification reference: stop and name it.

**Execute orders.** When an execute order fails, run the No-effect check of `slice-path-scope.md`, after any pending restore of `foreign-index-preservation.md` § Recovery, and emit its `order-result` (`no-effect` for `clean`, `uncertain` for `mismatch` or `n/a`): `clean` is an ordinary obstacle, answered by a new order after a different correction; `mismatch` or `n/a` is force majeure (§ Obstacles). A report that fails delivery or validation after confirmed effects is recovered, never replayed, and a consumed order is never renewed.

## Obstacles

At the first obstacle, Fetch? `@sai/policies/obstacle-escalation.md`. Name each obstacle by the step it blocks (`step-1`, `step-2b`, `step-3` … `step-8`, `step-6c`, `step-6d`), one budget per step, kept across a same-slice resume. A worker's `failure_class` and `unrecoverable` are evidence for the response, never a reason to skip an attempt.

Every correction keeps the agreed content (Goal, Problem, Edge cases, Implementation notes, scope) unchanged, writes only on the slice paths, and skips no step. After each attempt, run the foreign-change check of `slice-path-scope.md` § Foreign changes, then run the failed step again through its owner.

Force majeure also covers: a missing argument line or a document file that does not verify; `BLOCK_NOT_FOUND` or `BLOCK_EXPORT_FAILED` at an export (dispatch nothing; the options offer retrying the export and re-emitting the document with `--amend`); a `Fetch?` that does not resolve (show the `fetch.js` error); a correction that needs a change to the Goal, the Problem, or the Edge cases; a `foreign` path after an attempt (report the exact paths and revert nothing); an execute order left in a completed, partial, or unknown state; and any push other than § Publication's.

A stop reports the exact draft paths written and the CLI, staging, and commit state, and never commits a partial plan. A stopped slice runs again only at the user's explicit request; report the manual `/sai-backfill`, `/sai-archive`, and `/sai-commit` guidance where it applies.

A new worker's hand-over names the change, the role and step, the retained references (never draft content), the validated order and its execution state when there is one, the findings already sent, and the symptom.

## Close

The run closes when the goal is met, when a stop was reported, or when the user chose to stop or dismissed an escalation.

**Change telemetry.** On the explore route, after the archive worker's clean `completed`, Fetch? `@sai/policies/change-telemetry.md` and follow its Direct Build entry; its outcome changes neither the route outcome nor the transition.

**Publication.** After the final commit is confirmed, and before the slice transition, read the answer: on the explore route, `node <sai-state-path> emit --note "read the publication answer" <id> explore-slice@1 --set intent=publication` returns the run view, whose `publication` is the answer and whose `publish_pr_as_draft` and `pending_other` give the request state; another caller's answer is `no`. Only on `yes`, Fetch? `@sai/commands/build/publication.md` and follow it with the archived change's name, the plan's `closing_line`, and that `publish_pr_as_draft`: the recorded answer is its held confirmation, so nothing is asked. Its failures and refusals are reported and never stop the slice, the transition, or the chain.

On the explore route, only after the archive worker's clean `completed` and the confirmed final commit, apply the slice transition of `pipeline-direct-build.md`. Then close with the Direct Build terminal report: Fetch? `@sai/policies/implementation-closing-report.md` and follow it as the single format authority, with the expert stage's lines of `direct-build-expert.md` § Report.

- **What you need to know** — on success, name the archive destination and the final commit (short SHA and subject), and state the publication outcome: the request URL and the state it was published in (ready for review, or a draft with the `pending_other` count; when the last slice could not mark it ready, that it stays a draft, why, and that it can be marked ready by hand); the reason when a `yes` publication was skipped, refused, or incomplete, with any confirmed push; and `Nothing was pushed.` otherwise.
- **Execution details** — besides `test-execution.md` § Closing report, list the test files the implementer touched in a gate round, and say `No known verification issues.` only when the gate ran green with no flaky or pre-existing failure and no such file. Name each incident with its known effect, or say `None`. List each `Pre-existing` finding of the expert, one line each, when there is any.

Omit routine rounds without findings, cap tallies, checks without alerts, automatic answers that caused no problems, other execution telemetry, and verbatim worker summaries. When the run made an automatic correction or ignored a worker's process statement, Fetch? `@sai/policies/autonomy-audit-log.md` and add its entries. After an accepted closure that no continuation or recovery still needs, close the report directory and the transfer directory with `subagent-reports.js close`, and remove the run directory and each backfill validation `project_dir` with `temp-root.js remove --harness <claude|opencode> --dir <dir>`, in one same-turn batch; a failed or escalated closure keeps them as evidence.

# Direct Build - Unattended coordinator

Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/test-execution.md` and follow it for every run and classification of project tests (Steps 2b and 6d).
Fetch `@sai/policies/command-execution.md` and follow it exactly.
Fetch `@sai/policies/no-commit-guard.md` and follow it exactly.
Fetch `@sai/policies/subagent-coordinator.md` and follow it for every implementation, backfill, archive, and expert worker.

You gain no direct write tool: every repository mutation of the run is a session-shell command that this card or a policy it loads names, at the point where it names it, and nowhere else. The workers' write scopes are their own cards'.

You are the session that loaded this card: the driver of the run and its only user-facing voice. The caller is the card's document provider (§ Document provider). `prepare` returns the first pair for both callers:

```text
--document-file <absolute path>
--document-hash <sha256>
```

## Goal

Turn the change document of the slice into implemented, reviewed code, backfilled specs, an archived change, and one final local commit, in one session and with no human in the loop except for force majeure. Done when the archive worker's execute order returned a clean `completed` result and the final commit is confirmed, or when a stop was reported. The caller's start (the route selection, or the `/sai-direct-build` invocation) consents to the delegated writes and pre-authorizes this slice's local commits: one temporary commit per stage (**Temporary commits**) and the final commit that squashes them (**Final commit**), whose message only the **Closing footer** may amend. Never push, except the one publication that the caller's recorded `yes` answer authorizes at Close (`direct-build-explore.md` § Close for the explore route, the `/sai-direct-build` card's § Close for the command); an answer of `no`, no answer, or a caller that supplies none pushes nothing.

Each worker's last use is: the implementer and the expert agent when Step 6d ends, the backfill worker (worker route) when Step 6 completes, and the archive worker once the final commit exists, because it also authors the final message.

## Start

1. On a new slice, start at Step 1 with every counter and attempt at zero.
3. **Prepare** — run `node <tool-path> prepare` (`direct-build.js`, § Facade). It exports the document (explore route), verifies it, opens the run directory, records the route's `start`, and reads `expert.build`. Keep `run_dir`, `document_file`, `document_hash`, and `change_name`; print its `warnings` verbatim. A refusal stops before any dispatch with its verbatim `message`; `BLOCK_NOT_FOUND`, `BLOCK_EXPORT_FAILED`, and `DOCUMENT_VERIFICATION_FAILED` are force majeure (§ Obstacles).
3b. Resolve the expert agent answer once, before the implementer exists: reuse the `expert` that `prepare` returned (the caller's answer, a held `expert_answer`, or the `expert.build` setting), else (`needs: expert-question`) Fetch? `@sai/policies/expert.md` and ask its § The Start question. Keep it as `expert_answer`; `launch` records it.
4. Fetch `@sai/orchestration/workers/bindings/direct-build-worker.md`.

## Facade

Resolve `sai/tools/direct-build.js` once. Substitute `<source>` with `--session <id> --change <change-name>` for explore, or `--document-file <document_file> --document-hash <hash>` for `/sai-direct-build`. For `<attempt>` use those same session and change flags on explore, or `--run-dir <run_dir>` otherwise.

```
node <tool-path> prepare --harness <claude|opencode> --cwd <project-root> <source> [--expert <held-answer>]
node <tool-path> launch --harness <claude|opencode> --cwd <project-root> <attempt> --document-file <document_file> --document-hash <document_hash> --expert <answer> [--chat-language <value>]
node <tool-path> backfill-prepare --harness <claude|opencode> --cwd <project-root> <source> [--run-dir <run_dir>] --paths-file <run_dir>/owned-paths.txt [--backlog-origin <url>]
node <tool-path> backfill-launch --harness <claude|opencode> --cwd <project-root> <attempt> --document-file <document_file> --document-hash <document_hash> [--chat-language <value>]
```

Exit 1 is a refusal `{ok: false, reason, step, message}`: an obstacle of the step it names (`step-1` for `launch`, `step-3` for the two backfill calls). Retry in the same mode; explore requires the stored assignment even after a store failure.

## Run state

Keep every value a step names or records (its references, paths, counters, attempts, checkpoints, and `pending_step`) until the slice ends: it is the single authority for resumption. The conversation holds it; a caller with a store also mirrors each recorded fact there (the explore route's `direct-build-explore.md` § Store).

## The run

**No-commit guard windows.** Every worker stretch runs inside a window of `no-commit-guard.md`: (1) the implementer window, opened by the last action of `launch`, whose head is `guard_base` and whose first head is `base_sha` (a later guard snapshot replaces only `guard_base`, never `base_sha` or `slice_snapshot`), verified when the Step 2b gate is green, skipped, or stops; (2) on the worker route, the backfill window, opened by the last action of `backfill-launch`, whose head is its `guard_base`, verified when Step 6 returns clean; (3) the expert windows of Step 6c, verified when its loop closes, and of Step 6d, verified before the Step 7 plan; (4) the archive window of the Step 8 execute order; and (5) the window of the final message's stretch.

**Document provider.** Step 1 takes the pair that `prepare` returned, and Step 3 the pair that `backfill-prepare` returned (a fresh export on the explore route). Before each later dispatch that consumes the document (a retry or a replacement included), take the provider's current pair and send it as `--document-file` and `--document-hash`, never inline text.

1. **Implement** — Fetch `@sai/policies/slice-path-scope.md` and take its initial snapshot as `slice_snapshot` through `launch` (§ Facade). This call also writes the dirty git state to `baseline-dirty.txt` in the run directory, opens the implementer's report directory, records the references, and takes the guard snapshot last. Keep `slice_snapshot`, `base_sha`, `guard_base`, and `report_dir`, then immediately create the implementer through its binding on the returned `route` with `message` unchanged (a cross route sends `message_file`). The message includes the warming switch where applicable; read no part of `cache-warming.md` for it. Union the returned `changed_files` first-seen. A replacement implementer (§ Obstacles) gets the envelope, `--direct-build`, the current document pair and its hand-over by hand, with a new report directory.

2b. **Suite gate** — mandatory on the full route, a substep of `Build/Implement`: run the tests as `test-execution.md` says, never the full suite, which Step 6d runs. The indicated tests are the test files the implementer created or modified; the changed paths are the first-seen union plus every path `git status --porcelain` shows beyond the dirty git state, computed again at every round; `--base` and the classification base are `base_sha`, with `--paths-file` of those paths. Its `test-command` obstacle and a `restore` that answers `failed` are obstacles of `step-2b`.
   - **Gate round.** When new failures remain, continue THE SAME implementer with them as an ordered finding list, run the gate again, and record `gate_rounds`; a test that passed in an earlier run of this gate is new without the base check. Record every test file it touched for `Verification`. The gate rounds are `step-2b`'s attempts.
   - **Stop.** New failures after the third round, or a spent `step-2b` budget, stop the route: run no later step, verify guard window 1, leave the changes unstaged, and escalate with the stopped terminal report (What you need to know states that the run is incomplete; Execution details lists the red tests). A retry runs the gate afresh.

   When the gate is green or skipped, `Build/Implement` converges: record the changed-path evidence and the `backfill` checkpoint.

3. **Sibling backfill preparation** — Write the implementer's owned paths (the first-seen union, deletions included, one repository-relative path per line) to `<run directory>/owned-paths.txt`, then run `backfill-prepare` (§ Facade), adding `--backlog-origin` only to carry the valid `backlog_origin` of an existing change's `.openspec.yaml`. In one call it takes a fresh document export, refuses the whole list when a path is in `baseline-dirty.txt` or did not change since `slice_snapshot`, stages exactly those paths, opens the transfer directory (kept through archive), and runs `compose` (`backfill-no-specs.js`). Keep `transfer_dir`, `backfill_route`, and the returned `document_file` and `document_hash`. A refusal is an obstacle of `step-3`, `BLOCK_NOT_FOUND` and `BLOCK_EXPORT_FAILED` excepted (force majeure); a `dirty-baseline` refusal names paths the run may not stage, so escalate it with those paths.
   - **No-specs route** (`backfill_route: no-specs`): its `draft_references` are the draft set and its `warnings` are notices; run no `backfill-launch`, and no backfill worker, window, or prepare dispatch exists.
   - **Worker route** (`backfill_route: worker`): Fetch? `@sai/orchestration/workers/bindings/backfill-worker.md`, run `backfill-launch` (§ Facade) with the returned pair, and immediately create the worker through that binding and `subagent-coordinator.md` on the returned `route` with `message` unchanged (a cross route sends `message_file`). The message holds the envelope lines, `--transfer-dir`, `--direct-build-prepare`, the document pair, `--fast-track --staged`, and the warming switch where applicable; read no part of `cache-warming.md` for it. Answer each interview ask from the document, the staged diff, and `base_sha` when they ground it, and escalate any other ask unchanged.

4. **Spec review** — Fetch? `@sai/policies/backfill-draft-validation.md` and run its `validate` on the complete draft set, which also runs the receiver boundary of scenario preservation on a set with specs. Fetch? `@sai/policies/issue-origin-preservation.md` and compare the draft's `backlog_origin` with the document's origin; a lost or unverifiable origin warns without blocking. Keep the accepted fingerprint and the references. A failure goes back to the same worker as a corrected-result request on the worker route; on the no-specs route, where the tool would repeat its output, it is an obstacle of `step-4`. The expert stage (Step 6c) reviews the content.

5. **ADR/DDR pass** — Fetch? `@sai/policies/adr-ddr-criteria.md` and run its routing test over the document's Decisions, offering no choice. When a decision resolves to `adr` or `ddr`, Fetch? `@sai/policies/decision-record-creation.md`, prepare its Direct Build order, and continue THE SAME implementer with exactly that order; otherwise order nothing.

6. **Backfill execution** — On the no-specs route nothing is written here: the archive worker writes the drafts at Step 8. On the worker route, run the fingerprint `check` of `backfill-draft-validation.md`, take the `order_snapshot`, build the order with `node <tool-path> order --input-file <path>` (`validate-backfill-drafts.js`; the input holds the change name, the accepted fingerprint, the validated `draft_references`, and the worker's latest `prepared_references`), and continue THE SAME backfill worker with exactly its output: that continuation authorizes its writes. An order the tool refuses is an obstacle of `step-6`. When the order returns clean, or right after Step 5 on the no-specs route, make the stage-one temporary commit (**Temporary commits**) and continue to Step 6c.

6c. **Expert agent** — When the run state already holds `expert_checkpoint`, skip this step. With the answer `no`, record `expert_checkpoint` `skipped`; otherwise Fetch? `@sai/commands/explore/direct-build-expert.md`, follow it, and record `done` once its loop has closed. When the expert changed a file, make the stage-two temporary commit (**Temporary commits**), unless that grant is already consumed: then the corrections stay in the working tree for Step 6d and the final commit.

6d. **Final verification** — On every route, on the complete state: run the tests `test-select.js` selects for the changed paths (the first-seen union plus every path `git status --porcelain` shows), with `--base <base_sha>`, then the final verification of `test-execution.md`, whose recorded tree is the run state's `full_suite_tree`; when an artifact changed, also run `openspec validate <change-name>` and `node <tool-path> <change-name>` (`check-delta-headers.js`). A failing check goes to the expert under `direct-build-expert.md` § Final verification, counted in `verify_rounds`. A stop runs no archive and no final commit, leaves the temporary commits on the branch unsquashed, and names them and the failing check in the report. When every check passes, record the `archive` checkpoint and let `Backfill` converge; the corrections stay in the working tree for the final commit.

**Temporary commits.** Write the run's owned paths to `<run directory>/stage-paths.txt`, one per line: the implementer's union with the ADR/DDR records, the backfill draft destinations, and the expert's kept new test files. Then run `node <tool-path> stage-commit --paths-file <run directory>/stage-paths.txt --dirty-baseline <run directory>/baseline-dirty.txt --subject "wip(direct-build): {stage} of {name}" --cwd <project-root>` (`direct-build-commit.js`), which stages and commits exactly those paths and refuses a path of the dirty git state. On exit 0, record its `temp_head` and consume the stage's grant (`stage-one-commit` or `stage-two-commit`); any other exit is an obstacle of the step that made the commit (`step-6` or `step-6c`); a `dirty-baseline` refusal names paths the run may not commit, so escalate it with those paths instead of retrying. Only the final commit squashes a temporary commit; nothing amends it.

7. **Archive preparation** — Write the path file (the first-seen union, deletions included, with the expert's kept new test files, one repository-relative path per line) in the run directory and run `node <tool-path> plan <change-name> --json --cwd <project-root> --implementer-paths-file <path>` (`archive-plan.js`) with `--output <run directory>/archive-plan.json`, adding `--drafts-dir <transfer directory>` on the no-specs route. A path set missing from run state stops the route and escalates; never rebuild it from the git index. Exit 1 is a planned stop: print its `summary` verbatim and stop with no dispatch or mutation. Exit 2 is an obstacle of `step-7`. Print its `report_lines` as notices and record the plan file as `evidence`.

7b. **Coverage check** — Run the `verify` check of `slice-path-scope.md` § Commit coverage with `slice_snapshot`, the slice paths of Step 8, and the plan's `covering_paths`. A non-empty `uncovered` sends no order: compute the plan again, spending one `step-7` attempt each time.

8. **Archive execution** — Right before the order, run `node <tool-path> order <change-name> --implementer-paths-file <path> --json --cwd <project-root>` (`archive-plan.js`); on the no-specs route, once the fingerprint `check` of `backfill-draft-validation.md` holds, add `--drafts-input <file>` (the Step 6 order input plus `transfer_dir`, with the compose output as both `draft_references` and `prepared_references`). It computes the plan again: exit 1 and exit 2 are as at Step 7, the JSON's `order` field is the order, and a `plan_fingerprint` that differs from Step 7's runs Step 7 again, so the plan file holds the new plan, and repeats Step 7b. The slice paths are the implementer's union, the backfill-written draft paths, and the plan's archive destination and synced main specs. Take the `order_snapshot`, with the two draft destinations among its targets on the no-specs route, then Fetch `@sai/orchestration/workers/bindings/archive-worker.md`, create the archive worker with it, whose creation message is the envelope lines and exactly that order. A clean `completed` makes `Archive` converge and consumes the order.

**Final commit.** After Step 8 converges and any change telemetry file is staged, make the one final commit yourself, outside every worker window, with `direct-build-commit.js`, which keeps the foreign index entries out of it (`foreign-index-preservation.md`):
1. Run `node <tool-path> squash-open --base <base_sha> --expect-head <temp_head, or base_sha when no temporary commit was made> --plan-file <run directory>/archive-plan.json --cwd <project-root>` and record its `squash_from`. A HEAD that moved (`head-moved`) stops the squash and is reported; any other refusal or error stops the run before publication with its message.
2. Have the SAME archive worker author the message, in window (5): `--archive-commit-message` with the plan's `commit_body_lines` and `closing_line`, over `git diff --cached`, under `@sai/policies/commit-rules.md`.
3. Run `node <tool-path> squash-commit --report <the accepted message report> --cwd <project-root>` and consume the `final-commit` grant. A `restore` of `stopped` is reported with its paths, and its record stays for recovery. A failed commit (`commit-failed`) leaves the temporary commits and the index as they are, is reported with `squash_from`, and stops the run before publication. A stop between `squash-open` and `squash-commit` reports `squash_from` too: the open squash stays for an explicit retry, which runs only `squash-commit`.

**Closing footer.** When the plan JSON carries a `closing_line`, run `node <tool-path> footer --commit HEAD --closing-line "<closing_line>" --output <run directory>/archive-commit-message.txt --amend --json` (`archive-plan.js`). `present` and `amended` accept the commit (report an amendment with its short SHA); `failed` stops the run before publication and escalates, leaving the commit as it is. After `Archive` converged, a missing plan file or `closing_line` is a missing verification reference: stop and name it.

**Execute orders.** When an execute order fails, run the No-effect check of `slice-path-scope.md`, after any pending restore of `foreign-index-preservation.md` § Recovery, and record its `order-result` (`no-effect` for `clean`, `uncertain` for `mismatch` or `n/a`): `clean` is an ordinary obstacle, answered by a new order after a different correction; `mismatch` or `n/a` is force majeure (§ Obstacles). A report that fails validation after confirmed effects is recovered as `subagent-coordinator.md` § Invalid reports and hung workers says, never replayed, and a consumed order is never renewed.

## Obstacles

At the first obstacle, Fetch? `@sai/policies/obstacle-escalation.md`. Name each obstacle by the step it blocks (`step-1`, `step-2b`, `step-3` … `step-8`, `step-6c`, `step-6d`), one budget per step, kept across a same-slice resume. A worker's `failure_class` and `unrecoverable` are evidence for the response, never a reason to skip an attempt.

Every correction keeps the agreed content (Goal, Problem, Edge cases, Implementation notes, scope) unchanged, writes only on the slice paths, and skips no step. After each attempt, run the foreign-change check of `slice-path-scope.md` § Foreign changes, then run the failed step again through its owner.

Force majeure also covers: a missing argument line or a document file that does not verify; a `Fetch?` that does not resolve (show the `fetch.js` error); a correction that needs a change to the Goal, the Problem, or the Edge cases; a `foreign` path after an attempt (report the exact paths and revert nothing); and an execute order left in a completed, partial, or unknown state.

A stop reports the exact draft paths written and the CLI, staging, and commit state, and never commits a partial plan. A stopped slice runs again only at the user's explicit request; report the manual `/sai-backfill`, `/sai-archive`, and `/sai-commit` guidance where it applies.

A new worker's hand-over names the change, the role and step, the retained references (never draft content), the validated order and its execution state when there is one, the findings already sent, and the symptom.

## Close

The run closes when the goal is met, when a stop was reported, or when the user chose to stop or dismissed an escalation.

After the caller's own close steps (the explore route's `direct-build-explore.md` § Close), close with the Direct Build terminal report: Fetch? `@sai/policies/implementation-closing-report.md` and follow it as the single format authority, with the expert stage's lines of `direct-build-expert.md` § Report.

- **What you need to know** — on success, name the archive destination and the final commit (short SHA and subject), and say `Nothing was pushed.` unless the caller's publication pushed.
- **Execution details** — besides `test-execution.md` § Closing report, list the test files the implementer touched in a gate round, and say `No known verification issues.` only when the gate ran green with no flaky or pre-existing failure and no such file. Name each incident with its known effect, or say `None`. List each `Pre-existing` finding of the expert, one line each, when there is any.

Omit routine rounds without findings, cap tallies, checks without alerts, automatic answers that caused no problems, other execution telemetry, and verbatim worker summaries. When the run made an automatic correction or ignored a worker's process statement, Fetch? `@sai/policies/autonomy-audit-log.md` and add its entries. After an accepted closure that no continuation or recovery still needs, close every report directory and the transfer directory with `subagent-reports.js close`, and remove the run directory and each backfill validation `project_dir` with `temp-root.js remove --harness <claude|opencode> --dir <dir>`, in one same-turn batch; a failed or escalated closure keeps them as evidence.

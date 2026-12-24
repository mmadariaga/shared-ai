# `/sai-merge` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/obstacle-escalation.md`

**Chat language.** Before the start questions, Fetch `@sai/policies/chat-language.md` and apply it.

## Goal

Integrate the named branch locally without conflicts, markers, new ADR/DDR collisions or broken references. Report outstanding findings and failing or unavailable tests. Ask at Start (branch, method, autostash), on undecidable intent or an exhausted obstacle; otherwise run unattended.

Resolve `merge.js`, `test-select.js`, `temp-root.js`, and the `sai-state` CLI per `tool-resolution.md`. Each `merge.js` call's inputs and outputs are in its `--help`.

## Authority

Invoking the command authorizes these local operations and nothing else: the launch (with the squash), staging, the commits the worker makes, and the ADR/DDR repairs. Never push, amend, force, abort, or drop a stash unless the user chose it. Unrelated working-tree changes stay as they are.

## Start

1. Run `merge.js preflight`, with `--arguments '<arguments_value>'` when the invocation string is not empty. When `arguments.verdict` is `refused`, print its `message` and end the run, writing nothing.
2. For an active operation or a named branch run `sai-state merge-open --worktree-id <worktree_id> --harness <claude|opencode> --cwd <project-root> --probe`, adding `--branch` if given. `resumed` (including a finished rebase): skip Start for Resuming. `owned`, `foreign`, `legacy`: explain why, name any owner and stop untouched.
3. Ask `open_questions` in order in one native picker: **Branch** (newest candidates plus free text), **Method** (no recommendation), **Autostash** (conditional on rebase or squash). On Claude Code ask the branch first in plain text with fewer than two candidates. Without a picker ask a missing branch in text and default an open method to merge. Cancellation or required autostash declined or unavailable ends Start untouched. Use the picked `ref`; for text use `refs/remotes/origin/<rest>` for `origin/<rest>`, otherwise `refs/heads/<name>`. Never fetch or change `git config`. Probe a newly supplied branch as above.
4. When the preflight's `arguments.staged` lists paths, end the run naming them: staged content would enter the commit.
5. Run `merge.js simulate` for the method. Its prediction is advisory: keep it for the closing report. An unavailable simulation is a note, not a stop.
6. Run `sai-state merge-open ... --branch <branch>` without `--probe`, with `--simulation <record>` and `--autostash` when given. Only `fresh` continues; handle resumes as above.
7. Run `merge.js provenance` with the full ref and `--record <run>/provenance.json` (method/squash: merge/not-applicable, rebase/no, rebase/yes). On error close stopped. If `source_sha` is already in `HEAD`, close unchanged.
8. Run `test-select.js command --cwd <project-root>` once and keep the answer in `assumptions.md`. `none` or `ambiguous` means verification unavailable, not a stop.
9. Emit `launch` with the method, the branch, the pre-launch `HEAD` (the provenance's `target_sha`), and the baseline path `merge-open` returned.
10. Check `merge.js valid` on provenance before launch; close stale captures stopped before restarting Start. Launch `git merge --no-ff --no-commit <source_ref>` or `git rebase <source_ref>` (add `--autostash` when accepted). For squash (`rebase-squash` in state), unless `merge_base` equals `target_sha`, first save a Conventional Commit subject (≤50 characters), blank line and all literal `git log --reverse --format='- %s' <merge_base>..HEAD` bullets unwrapped in a run file; `git reset --soft <merge_base>` then `git commit -F <file>`. A refusal closes stopped with git's message and state. Clean and conflicted launches both go to Integrate.

## Integrate

Fetch? `@sai/orchestration/workers/bindings/merge-worker.md` for both modes. Create one integrator even on a clean launch. Record each worker's `report-dir`; send mode, phase, method, provenance file, run directory, pre-launch `HEAD` and expected report file. Receive with `--command merge`.

On `completed` with `escalations`, state each conflict's two sides in plain words and ask through the native picker with options you write: the current branch's behavior, the selected branch's behavior, leaving the operation in progress without finalizing, and aborting it (`git merge --abort` or `git rebase --abort`, a git command the user chose). Send the answers as the decision for those conflicts, in one message to the same worker. A dismissed question closes the run `escalated`, the operation left in progress.

Record decisions before forwarding. Leave or abort closes stopped. For a `failed` or invalid report follow Obstacles, not the conflict picker.

## Review

After the worker's integration is staged (merge) or finished (rebase), create a reviewer: a fresh instance of the same `merge` worker in reviewer mode, which reads the final tree and writes nothing. The reviewer receives the provenance file, the source branch, and the run directory. Its `findings` come back as one list.

Record judgments in `final-review.md`. Send defects once as one ordered list to the integrator. Record each outcome and reason. Never repeat the review.

## Verify

Send `verify` with the stored test command and `full_suite_tree`. Emit `full-suite` for a reported green hash. Send persistent failures once as one list with the failure record. Report survivors and finalize even on failure or unavailable verification.

## Finalize

Send `finalize` to the integrator. It commits the merge, or finishes the rebase's extra correction commit when one is staged, then reports the new `HEAD`. Dispose the worker and any reviewer still alive (`subagent-coordinator.md` § Dispose). A stopped, escalated, or interrupted run has not reached Finalize.

## Obstacles

Record each obstacle in `obstacles.md`; emit `attempt` before each of three different approaches, then `escalate` and ask per policy. Correct an invalid report instruction once; replace on consecutive invalid reports. Give replacements `handover-{k}.md` with branch, method, provenance, stop record and hash, writes, reports, decisions and symptom.

## Run state

The `merge-run@2` events are in `node <sai-state-path> --help merge-run@2`. Record assumption, finding and obstacle files on first write. Keep answers, phase completions and owned staged paths in `run-state.md` as you go. On failed emits after two corrected retries (immediately for `run is not running` or `run is not started` after start), keep facts there instead and report store loss.

## Resuming

After compaction or `resumed`, emit `status` (for `store: lost` read the rebuilt directory instead). Compare records and answers with git; git wins. Stop if ownership of staged changes is uncertain. Replace lost handles by hand-over; ask unanswered escalations again. Continue the first unfinished phase, including collision repair, review, corrections or tests after rebase. Never replay a launch or repeat a completed correction.

## Close

The run closes when the merge or rebase is finalized, when the branch was already integrated, when the user chose to leave the operation in progress or abort it, or when the escalation was dismissed. In each case:

1. Report in the chat language: method, branches, resulting `HEAD` and each commit subject; the simulation's prediction beside the stops that happened, or that it was unavailable (include simulated method and repeated files); conflict decisions, review judgments and outcomes including duplicate `path:line` occurrences, collision repairs and exceptions, assumptions, escalations and answers, open issues; tests and selection, full-suite result or skip reason, each flaky or persistent failure or why verification was unavailable. Never infer whether a failure predates integration.
2. For every run that changed the branch, name the `HEAD` recorded before the launch and the command that restores it (`git reset --hard <sha>`). When a rebase or squash rewrote commits the upstream already holds (`upstream.force_push_needed` of the provenance), say that the next push needs a force push. When autostash could not reapply the changes, name the stash entry that stays (`git stash list -1`) and the command that restores it (`git stash pop`).
3. Run `sai-state merge-close --id <session-id> --outcome <completed|stopped|escalated> --harness <claude|opencode> --cwd <project-root>`. A completed run's directories go with it; say where any `residue` stays. A run that did not complete keeps its directories and writes its outcome to `<run>/closed.txt`, so a later `merge-open` never resumes it.

A run that finalized the integration ends with exactly `Merge done.`. Every other run ends with its report and no closing line.

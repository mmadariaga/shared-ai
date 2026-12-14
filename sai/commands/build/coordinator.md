# `/sai-build` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, § The switch, § Warming diagnostic, § Dispose, and the **Wake acknowledgement** paragraph of § Arm, wake, and window; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain.

Implement one planned change in this session. The build is done when final verification passes and the build is squashed into one local commit.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> build --cwd '<project-root>' -- <arguments>` once. Forward the parsed words of `arguments_value` in order, each as its own single-quoted shell word, including empty words, with an embedded `'` written as `'\''`; quote the root the same way. The option grammar lives in `invocation.js build --help`.

On `ok: false`, print its `message` and stop before inspecting state, asking questions, writing, or dispatching workers. Only `ok: true` proceeds. Use its `change_name` as `{name}` throughout. Keep `parent_branch` for Implement and `publish` and `expert` as inputs to the answer policies. Read ownership first (§ Build state), then resolve the publication and expert answers before loading Implement.

Defer warming § Begin and any arm until the verdict accepts: warming writes state. On acceptance, run § Begin before ownership and the first question or dispatch.

## Publication answer

After the entry verdict and ownership check, Fetch? `@sai/policies/publication-answer.md` and follow § Resolve the answer with the parsed `publish` value and the `publication` field of the `implement-run@1` run view. A discarded run supplies neither a choice nor authorization evidence. Build accepts `yes`, `no`, or `draft`.

Keep the choice and session id. Right after Implement opens or recovers its run, record the choice with `node <sai-state-path> emit --note "record the publication answer" <id> implement-run@1 --set kind=publication --set value=<yes|no|draft>`; keep the authorization evidence in `publication-target.json` in the build directory once § Build state supplies it. The implement segment leaves the session open for this command's Close.

A positive choice authorizes only the non-force branch push and creation or update of one request on the held target, per `build/publication.md`. `yes` publishes ready for review, including marking an open draft ready. `draft` creates a draft or keeps an open request in its current state.

**The question.** Use the harness-native picker (Claude Code `AskUserQuestion`, opencode `question`): `Publish the PR/MR of the build of {name} when this run ends? Branch {branch}, remote {remote}. The branch is pushed without force. A new request is created ready for review or as a draft; an open request is updated, and the ready choice marks an open draft ready for review.` Options: `Publish ready request` (`yes`), `Publish draft request` (`draft`), `Do not publish` (`no`).

## Expert agent answer

After § Publication answer, Fetch? `@sai/policies/expert.md` and follow § The answer with the parsed `expert` value and the Build-owned state. Record the choice right after Implement opens or recovers its run. The checkpoint belongs to Build.

## Build state

The run base, the last temporary commit, and the dirty baseline outlive a stopped run, so a retry resumes from its last temporary commit instead of starting a new build. They live in `implement-run@1` (the session of § Publication answer), whose `build_base`, `build_head`, `build_dir`, `build_owner`, and `expert_checkpoint` fields survive a fresh start of the implement run. `/sai-deep-review` keeps its build state in the same session, so `build_owner` names the command that recorded it. Emit them as `--set kind=build_base --set commit=<sha>`, `--set kind=build_head --set commit=<sha>`, `--set kind=build_dir --set-path dir="<path>"`, `--set kind=build_owner --set value=build`, and `--set kind=build_reset`.

After the accepted entry verdict, resolve `sai-state` per `tool-resolution.md` and `spawn` with key `implement-{name}` to inspect state. Keep the id for Implement to open or recover the run; inspecting state does not emit `start`.

On a `discard` answer, Fetch? `@skills/safe-operations/SKILL.md` before retiring the abandoned run. The user's discard answer confirms that retirement.

1. **Read.** Before any question, emit `status` to that session, whatever the arguments, and take the recorded build fields. A `build_owner` of `deep-review` means an interrupted `/sai-deep-review` holds the build state. Ask one question, before any other, through Claude Code's `AskUserQuestion` or opencode's `question`: `An interrupted /sai-deep-review of {name} holds its build state, with temporary commits since {build_base, or `an unrecorded base` when none is recorded}. Discard it and start /sai-build?` Options: `Discard and start` (`discard`) and `Stop` (`stop`). On `discard`, retire the abandoned state. First run `test-select.js restore --record <path>` for each `swap` record of the read, whatever its stage, so no file of the change stays at its base version; a `failed` answer ends the run there, writing nothing else, and names the record. Then, when the read's stage is `running` or `escalated`, emit `close` with outcome `stopped`, so the implement segment starts fresh instead of resuming it; then emit `build_reset` and `status` again. The new read replaces the first one, and its recorded `expert_answer` and `publication` belong to the discarded run: neither is a source of this run's answers. Remove the discarded run's directory and its `build_dir`, when they still exist, with `temp-root.js remove --harness <claude|opencode> --dir <path>`. Treat this as a new build, and name the earlier temporary commits left unsquashed in the closing report. On `stop`, a cancelled question, or a run that cannot ask, end the run there, writing nothing, with `Cannot start /sai-build: an interrupted /sai-deep-review of {name} holds its build state; rerun /sai-deep-review {name} to finish it.`
2. **New build.** When no `build_base` is recorded: `base_sha` is `git rev-parse HEAD`. Create the build directory with `node <tool-path> mkdtemp --harness <claude|opencode> --prefix build-{name}-` (`temp-root.js`) and write `git status --porcelain` to `baseline-dirty.txt` in it: those paths are not the run's, and no stage, check, or commit of this run touches them. Emit `build_base`, `build_dir`, and `build_owner` (`build` here) right after Implement opens or recovers the run. Deep Review records these fields before its review, with owner `deep-review`. Use the same rule for a start-over.
3. **Retry.** When a `build_base` is recorded, it is `base_sha`, and the build continues that run. When the recorded `build_dir` is gone, create a new one with a new `baseline-dirty.txt` and emit `build_dir`. The run starts over instead (emit `build_reset`, then step 2, and say so in the closing report, naming the earlier temporary commits it leaves unsquashed) when `base_sha` is no longer an ancestor of `HEAD` (`git merge-base --is-ancestor`), or when `expert_checkpoint` is recorded and `HEAD` differs from the recorded `build_head`.
4. **Build commit.** When segment 1 completes, emit `build_head` with `HEAD`: the step commits of segment 1 are the build's temporary commit, and every later stage diffs from the last recorded `build_head`.
5. **Full-suite tree.** After each green full-suite run of the final verification, write `git rev-parse HEAD^{tree}` to `full-suite-tree.txt` in the build directory. The skip rule of `test-execution.md` § Final verification (E2) reads that file, so a resumed build whose final verification passed but did not reach the commit does not run the suite again.

## Segments

1. Implement segment: once the verdict, ownership and answers allow implementation to proceed, Fetch? `@sai/commands/implement/coordinator.md` and follow it with `change_name`, `parent_branch` and the held session id as same-session values. Prepare or recover the build baseline (§ Build state steps 2–3), then let Implement open or recover its run. Record the answers and applicable build fields at that boundary, before continuing Implement. It also applies the open fixable findings of the existing audit reports. No wrapper is entered again and no approval is asked between segments.
2. Expert stage and review stage: when the expert agent answer is `auto` or `ask` and the run state holds no `expert_checkpoint`, Fetch? `@sai/commands/build/expert-checkpoint.md` and run its two stages as it says, after segment 1 completed and before the final verification. Each stage ends with one local temporary commit, made by this command after the stage's feedback rounds have closed. The expert stage keeps the build worker of segment 1 alive until its feedback rounds close, so segment 1 hands its worker over to this command instead of disposing it. The review stage dispatches the review worker of `sai/commands/review/worker.md` § Build patch mode directly; the review coordinator and its `review.md` do not run in `/sai-build`.

No review segment runs after the review stage: one review stage runs per run, and the next `/sai-build` run reviews again. Segment 1 creates no decision records; this command creates them before the final verification.

Segment 1 disposes its own workers when it ends, in every outcome, as `worker-lifecycle.md` says, except the build worker that the expert stage keeps (step 2). A segment starts only when the previous one completed, including a segment 1 that completed with no new work. When segment 1 ends blocked (an escalation the user did not resolve), stopped, or with a failed precondition, print its report and end the run without a closing line, and do not start any later stage.

## Decision records

After the stages (or right after segment 1 under `no`) and before the final verification, Fetch? `@sai/policies/decision-record-creation.md` and create the decision records. Work from the code and the deviations that the closing report of segment 1 and of the stages list, and add the records to the report as that policy says. Its one local commit is a temporary commit: the final commit squashes it. A later run does not repeat a record that already cites the change.

## Final verification and final commit

1. **Final verification (I4).** Run the final verification of `@sai/policies/test-execution.md` § Final verification: the full suite once on the final tree with `cache_bypass` set when the resolver gives one, unless its skip rule applies (E2), then `openspec validate` and `check-delta-headers.js` when change artifacts changed. The changed paths are the paths changed against `base_sha`, committed or not, untracked included, minus the baseline-dirty paths of § Build state.
2. **Expert correction on failure.** When the verification fails, the expert (still the owner of the build) corrects the failure in at most three rounds, with the verification-failure procedure and the out-of-product check of `@sai/commands/build/expert-checkpoint.md`. Each round reruns the failed tests plus the tests related to the files its correction changed (E3); the full suite is not repeated. A retry whose stages had already closed creates a new expert as that file's expert stage does, for these rounds only. With the answer `no`, no expert exists and no correction round runs: a failing verification goes straight to step 3.
3. **Stop on failure (I5).** When the verification still fails after the expert's last round, make no final commit, publish nothing, leave the temporary commits on the branch unsquashed, keep the session and the build state, and end the run with a stopped closing report that names the run base, the temporary commits (`git log --oneline <base_sha>..HEAD`), the correction paths left uncommitted in the working tree, and the failing check. A retry (`/sai-build {name}`) starts from the last temporary commit (§ Build state, step 3).
4. **Final commit (I1).** When the verification passes, squash the run's commits into one. Refuse the squash when the index holds a staged change (`git diff --cached --name-only`): name those paths and stop as step 3 does. Otherwise run `git reset --soft <base_sha>`, which moves only this run's own unpublished commits and leaves their changes in the index; `git add` the product paths the correction rounds changed, each checked with `git check-ignore -q` first; and make one commit of the index with a Conventional Commits message of at most 50 characters. The baseline-dirty paths and `SAI_LEARNINGS.md` stay out of it. Emit `build_reset` right after the commit, so an interruption after it never squashes again. No push occurs here.

## Close

**Expert and review stages.** When the answer is `auto` or `ask`, the stages of `@sai/commands/build/expert-checkpoint.md` ran before the final verification and each made its temporary commit. When the answer is `no`, no stage ran. The final commit of the Final verification step holds the whole build, decision records included; only the telemetry commit comes after it.

**Telemetry.** After the final commit and before the report, Fetch? `@sai/policies/change-telemetry.md` and record the change telemetry as it says, with `--command sai-build` and no `--run-dir`; its one line, when it has one, goes into the report.

**Publication.** After the telemetry commit, a `yes` or `draft` with a held target reaches publication: Fetch? `@sai/commands/build/publication.md` and follow it with the change name, authorized target, `publish_pr_as_draft` (`false` for `yes`, `true` for `draft`), and the unresolved disagreements as pending findings; excluded findings are empty. Print its one-paragraph outcome, or why no target could be authorized, before the closing line. A skipped or failed publication leaves the build completed and any confirmed push in place.

**Session.** When the run completed (the publication step included, whatever its outcome), `close` the `sai-state` session of key `implement-{name}` that the segments left open (§ Publication answer), and remove the build directory with `node <tool-path> remove --harness <claude|opencode> --dir <build directory>` (`temp-root.js`), after the publication step and before the report. A run that fails, is stopped, or ends blocked leaves both, so a rerun finds the recorded answers and the build state.

After the last stage that ran ends, print the report of each segment and stage. A segment's own closing line is replaced by this command's.

- **Stages**: print the closing report of `@sai/commands/build/expert-checkpoint.md` for each stage that ran (its rounds, decisions, and temporary commits), or that no stage ran when the answer is `no`.
- **Final verification passed and the final commit was made**: print the **Archive hint**, then end with exactly `Build done.` The **Archive hint** is the next command for a new chat: `/sai-archive {name} --push yes` when the answer is `yes` or `draft` and the publication step confirmed the push of this branch; otherwise `/sai-archive {name} --push no`. The push counts as confirmed only when the publication step's result reports the branch pushed; an answer of `no`, a skipped publication, a refused or failed push, and a `draft` whose push did not complete give `--push no`.
- **Final verification still failed after the expert's last round** (I5): print the stopped closing report that names the temporary commits, the failing check, and the retry instruction `/sai-build {name}`, which restarts from the last temporary commit. End with no archive hint and no `Build done.`
- **Segment 1 failed, was stopped, or ended blocked**: print its report and end the run without a closing line.

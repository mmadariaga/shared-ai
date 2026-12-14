# `/sai-build` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Implement one planned change in this session. The build is done when final verification passes and the build is squashed into one local commit.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> build --cwd '<project-root>' -- <arguments>` once. Forward the parsed words of `arguments_value` in order, each as its own single-quoted shell word, including empty words, with an embedded `'` written as `'\''`; quote the root the same way. The option grammar lives in `invocation.js build --help`.

On `ok: false`, print its `message` and stop before inspecting state, asking questions, writing, or dispatching workers. Use its `change_name` as `{name}` throughout.

Defer the warming read, § Begin, and any arm until the verdict accepts: warming writes state, and a refused entry never uses it. On acceptance, resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, § The switch, § Warming diagnostic, § Dispose, and the **Wake acknowledgement** paragraph of § Arm, wake, and window; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain. Then run § Begin before ownership and the first question or dispatch.

## Ownership and continuity

Run `sai-state implement-inspect` once with caller `build`, the accepted name and any parsed `publish` and `expert` values (see `--help`). Hold the id and inspection token. Print a failed verdict's detail and stop. On `conflict`, Fetch? `@sai/policies/implement-ownership.md` and follow it before processing answers.

## Answers

Use the inspection verdict's resolved answers and outstanding questions. Print its settings warnings and notices verbatim once and name the source of each resolved answer. Report differing flag replacements at Close (§ Close, **Answers**).

**Publication answer.** For a fresh positive answer, an outstanding publication question, or matching saved evidence, Fetch? `@sai/policies/publication-answer.md` and follow § Hold the authorization. Apply § Resolve the answer's branch exception to a pending question.

**The question.** `Publish the PR/MR of the build of {name} when this run ends?` Options: `Publish ready request` (`yes`), `Publish draft request` (`draft`), `Do not publish` (`no`). Give the target context in § Resolve the answer. Either positive choice covers one non-force branch push and one request on that exact target. `yes` creates a ready request or updates an open one, marking an open draft ready. `draft` creates a draft or updates an open request without changing its state.

**Expert agent answer.** When outstanding, Fetch? `@sai/policies/expert.md` for its Start question. The answer controls the Build checkpoint.

**Answer round.** Ask only outstanding questions, publication first, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).

- If any remains, Fetch? `@sai/policies/question-rounds.md` for one native round or consecutive native calls when batching is unavailable, and Fetch? `@sai/policies/question-context.md` for the preceding context and short picker labels.
- Without a native picker but with interactive chat, Fetch? `@sai/policies/remember.md` for plain text: present the same pending options and context together and wait. Re-ask an ambiguous choice; it grants no authorization.

Stop before loading Implement if a required question cannot be presented. Override the round's pending rule: a dismissed question is `no`; a dismissed round applies that rule only to the questions it presented. Keep previously resolved answers.

## Build state

Use `run.build_base` as `base_sha` and `run.build_dir` as the build directory. Its `baseline-dirty.txt` excludes pre-existing dirty paths from this run's stages, checks and commits.

- **Git.** Every commit and attribution of this command goes through `sai/tools/plan-git.js` (resolved per `tool-resolution.md`; its `--help` owns the verdicts) with `--build-dir <build directory>` and `--cwd <project root>`. Before its first call, run `baseline --base <base_sha> --adopt-head`; it answers `existing` when segment 1 recorded it, and on a retry whose build directory was recreated it adopts the run's earlier commits. Stage and decision-record commits chain on segment 1's step commits, and the final commit squashes them all; a refusal or `uncertain` verdict stops the run as **Stop on failure (I5)** does.
- **Build commit.** When segment 1 completes, emit `build_head` with `HEAD`: the step commits of segment 1 are the build's temporary commits, and every later stage diffs from the last recorded `build_head`.
- **Full-suite evidence.** After each green full-suite run of the final verification, write the token of the `snapshot` taken right before it to `full-suite-snapshot.txt` in the build directory. The skip rule of `test-execution.md` § Final verification (E2) compares it with the token of the next verification's `snapshot`, so a resumed build whose final verification passed but did not reach the commit runs the suite again only when its effective inputs changed.

## Segments

1. Implement segment: once the verdict, ownership and answers allow implementation, Fetch? `@sai/commands/implement/coordinator.md`. Run `sai-state build-open` once in phase `build` with the held id and inspection token, settled answers and any fresh held target (`--help` defines the inputs). On failure print the detail and stop before dispatch. Keep its authorized target for Close, and report a start-over and any unsquashed commits or warnings. Give Implement the opening verdict, `change_name`, and parsed `parent_branch` as same-session values. It also applies open fixable findings of existing audit reports.
2. Expert stage and review stage: when the expert agent answer is `auto` or `ask` and the run state holds no `expert_checkpoint` or holds `expert`, Fetch? `@sai/commands/build/expert-checkpoint.md` and run its two stages as it says, after segment 1 completed and before the final verification. Each stage ends with one local temporary commit, made by this command after the stage's feedback rounds have closed. The expert stage keeps the build worker of segment 1 alive until its feedback rounds close, so a completed segment 1 hands its worker over to this command when the expert stage will run next. The review stage dispatches the review worker of `sai/commands/review/worker.md` § Build patch mode directly; the review coordinator and its `review.md` do not run in `/sai-build`.

No review segment runs after the review stage: one review stage runs per run, and the next `/sai-build` run reviews again. Segment 1 creates no decision records; this command creates them before the final verification.

Segment 1 disposes its own workers when it ends, in every outcome, as `worker-lifecycle.md` says, except the build worker that the expert stage keeps (step 2). A segment starts only when the previous one completed, including a segment 1 that completed with no new work. When segment 1 ends blocked (an escalation the user did not resolve), stopped, or with a failed precondition, print its report and end the run without a closing line, and do not start any later stage.

## Decision records

After the stages (or right after segment 1 under `no`) and before the final verification, Fetch? `@sai/policies/decision-record-creation.md` and create the decision records. Work from the code and the deviations that the closing report of segment 1 and of the stages list, and add the records to the report as that policy says. Its one local commit is a temporary commit the final commit squashes: make it with `checkpoint`, the record and index paths as its paths file and the policy's message, so ignored paths stay out. A later run does not repeat a record that already cites the change.

## Final verification and final commit

1. **Final verification (I4).** Run the final verification of `@sai/policies/test-execution.md` § Final verification: the full suite once on the final tree with `cache_bypass` set when the resolver gives one, unless its skip rule applies (E2), then `openspec validate` and `check-delta-headers.js` when change artifacts changed. Use the test command segment 1 wrote to `test-command.json` in the build directory; when there is none, resolve it now and write it there. Take `snapshot --candidate` right before each verification run, a skipped suite included, adding `--paths-file <build directory>/correction-paths.txt` once a correction round wrote it: the token of the run that passes binds the final commit to the tree it verified. `candidate-mismatch` names paths whose working content is not what `finalize` would commit: stop as step 3 does, naming them. The changed paths are the paths changed against `base_sha`, committed or not, untracked included, minus the baseline-dirty paths of § Build state.
2. **Expert correction on failure.** When the verification fails, the expert (still the owner of the build) corrects the failure in at most three rounds, with the verification-failure procedure and the attribution of `@sai/commands/build/expert-checkpoint.md` (Fetch? it when this run has not loaded it; its § Workers creates the expert on first need); the accepted and adopted paths of each round join `correction-paths.txt` in the build directory. Each round reruns the failed tests plus the tests related to the files its correction changed (E3); the full suite is not repeated. The expert runs the failed tests with proof: Fetch? `@sai/commands/implement/proof.md` and apply its approval, broker, verify and fall-back rules, approving the failed test lines as checks of role `expert` in a proof directory opened under the build directory, keeping its record in `proof.json` there, naming the resolved tool path, directory, approval and check ids in the round's procedure, and verifying with `--command expert`; you run the related tests and every check whose proof does not verify. Stop that broker when the final verification ends. With the answer `no`, no expert exists and no correction round runs: a failing verification goes straight to step 3.
3. **Stop on failure (I5).** When the verification still fails after the expert's last round, make no final commit, publish nothing, leave the temporary commits on the branch unsquashed, keep the session and the build state, and end the run with a stopped closing report that names the run base, the temporary commits (`git log --oneline <base_sha>..HEAD`), the correction paths left uncommitted in the working tree, the failing check, and the retry instruction of § Close. A retry starts from the last temporary commit when § Ownership and continuity identifies the same run.
4. **Final commit (I1).** When the verification passes, run `finalize --base <base_sha> --snapshot <token> --message "<message>"`, adding `--paths-file <build directory>/correction-paths.txt` when a correction round wrote it. It squashes every temporary commit of the run onto `base_sha` with their committed content, adds the correction paths, leaves unrelated staged work staged, and refuses when the tree changed after the verified snapshot; the baseline-dirty paths and `SAI_LEARNINGS.md` stay out of it. The message is a Conventional Commits message of at most 50 characters. `committed` or `existing` is the final commit, and `empty` (a rerun of an already built change) needs none; any other verdict stops as step 3 does, naming its reason. Emit `build_reset` right after one of those three verdicts, so an interruption after it never squashes again. No push occurs here.

## Close

**Expert and review stages.** When the answer is `auto` or `ask`, the stages of `@sai/commands/build/expert-checkpoint.md` ran before the final verification and each made its temporary commit, unless the product was empty. When the answer is `no`, no stage ran. The final commit of the Final verification step holds the whole build, decision records included; only the telemetry commit comes after it.

**Telemetry.** After the final commit and before the report, Fetch? `@sai/policies/change-telemetry.md` and record the change telemetry as it says, with `--command sai-build` and no `--run-dir`; its one line, when it has one, goes into the report.

**Publication.** After the telemetry commit, a `yes` or `draft` with a held target reaches publication: Fetch? `@sai/commands/build/publication.md` and follow it with the change name, authorized target, `publish_pr_as_draft` (`false` for `yes`, `true` for `draft`), and as pending findings the stage disagreements left open plus the entries of `pending-findings.md` in the build directory (segment 1's step-review findings that survived their fix rounds and the audit findings it left open with a deviation), each with identifier, title, and reason; excluded findings are empty. Print its one-paragraph outcome, or why no target could be authorized, before the closing line. A skipped or failed publication leaves the build completed and any confirmed push in place.

**Session.** When the run completed (the publication step included, whatever its outcome), `close` the held `sai-state` session and remove the build directory with `node <tool-path> remove --harness <claude|opencode> --dir <build directory>` (`temp-root.js`), after the publication step and before the report, once `answers.txt` is read. A run that fails, is stopped, or ends blocked leaves both, so a rerun finds the recorded answers and the build state.

After the last stage that ran ends, print once each the report segment 1 prepared and the report of each stage. A segment's own closing line is replaced by this command's.

- **Answers**: in every outcome below, before the reports, one `Answers:` line listing the lines of `answers.txt`, which `build-open` rewrote for this invocation; nothing when it is empty.
- **Stages**: print the closing report of `@sai/commands/build/expert-checkpoint.md` for each stage that ran (its rounds, decisions, and temporary commits), or that no stage ran when the answer is `no` or the product was empty.
- **Final verification passed and the final commit was made, or `finalize` answered `empty`** (say that nothing was left to commit): print the **Archive hint**, then end with exactly `Build done.` The **Archive hint** is the next command for a new chat: `/sai-archive {name} --push yes` when the answer is `yes` or `draft` and the publication step confirmed the push of this branch; otherwise `/sai-archive {name} --push no`. The push counts as confirmed only when the publication step's result reports the branch pushed; an answer of `no`, a skipped publication, a refused or failed push, and a `draft` whose push did not complete give `--push no`.
- **Final verification still failed after the expert's last round** (I5): print the stopped closing report that names the temporary commits, the failing check, and the retry instruction. With the answer `auto` or `ask` it is `/sai-build {name}`, which restarts from the last temporary commit. With `no` it is: fix the failing check and rerun `/sai-build {name}`, or rerun `/sai-build {name} --expert auto` so the expert stages run and correct it. End with no archive hint and no `Build done.`
- **Segment 1 failed, was stopped, or ended blocked**: print its report and end the run without a closing line.

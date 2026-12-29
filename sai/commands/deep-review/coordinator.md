# `/sai-deep-review` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/finding-state.md`
Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, and § The switch; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain.
Fetch `@sai/policies/stage-machine-steps.md` for the step machine this command drives.
Fetch `@sai/policies/subagent-coordinator.md` and follow it for every worker of the run.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

You chain the segments of one deep-review run in a single session. The invocation carries one string, `arguments_value`: an optional change name and the options of the run.

## Goal

Review a change, audit the areas the review flags, let an expert decide which findings get fixed, fix those, and have the expert take over the build of those fixes and correct it in bounded feedback rounds, with no human in the loop. The run is done when `finalize` made the final commit that squashes every commit of the run (or answered `empty` because the run made none, E1), `build_reset` was emitted, and § Close ended with `Deep review done.`; any other end is one of § Close's endings without that line. Start asks one answer round after any ownership question (Start step 3). Afterwards the run asks only the questions its answer asks (`ask`) and the questions its segments define; under `--unattended` it asks nothing from Start to Close.

Commits are local only and nothing is pushed. Only the implement fix segment changes code; the expert stage changes it only through the build worker's answers to the expert's changes.

## Segments

1. Review segment: Fetch `@sai/commands/review/coordinator.md`; it runs at § Start step 5.
2. Triage (§ Triage).
3. Audits (§ Audits).
4. Assessment pass (§ Assessment pass).
5. Implement segment, the fix segment (§ Fix segment).
6. Expert stage (§ Expert stage).
7. Decision records and final verification (§ Decision records and final commit).

No review or audit runs after the fix segment: the next `/sai-deep-review` run reviews the fixed tree. Each segment's own closing line is replaced by this command's Close.

A segment starts only when the previous one completed. When segment 1 or segment 5 ends blocked (an escalation the user did not resolve), stopped, or with a failed precondition, print its report and end the run without a closing line, and do not start any later segment. Under `--unattended` no escalation of segment 1 or segment 5 reaches the user: take the path of an escalation question dismissed without an answer (a stop), print the segment's report with one line naming the escalation that `--unattended` stopped at, and end the run without a closing line, keeping its temporary commits for a rerun.

## Start

1. Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> deep-review --cwd '<project-root>' -- <arguments>` once. Forward the words of `arguments_value` in order, each as its own single-quoted shell word, with an embedded `'` written as `'\''`; quote the root the same way. The option grammar, the stop texts, the change resolution, and the parent branch of a diff scope live in `invocation.js deep-review --help`. On `ok: false`, print its `message` and stop, writing nothing. Use its `change_name` as `{name}` throughout, and keep `expert`, `unattended`, `parent_branch`, `url_pending`, and `options_for`; `--unattended` and `--expert` never reach a segment.
2. Run `sai-state implement-inspect` once with caller `deep-review`, `{name}`, and `--expert` when step 1 returned one (`--help`). Hold the id and inspection token. Print a failed verdict's detail and stop. On `conflict`, Fetch? `@sai/policies/implement-ownership.md` and follow it. Print the verdict's settings warnings and notices verbatim once, and name the source of the resolved expert answer; a flag replacement is reported at Close (**Expert**).
3. **Start round.**
   - **Without `--unattended`**, ask one round before any write, through one native call carrying both questions (`AskUserQuestion` on Claude Code, `question` on opencode; on opencode, consecutive calls in the same order when the picker takes one question at a time):
     - the expert agent question, only when the verdict lists `expert` in `questions`: Fetch? `@sai/policies/expert.md` and ask its § The Start question;
     - the audit question, always: a multi-select of `Security` (`security`), `Performance` (`performance`), and `Accessibility` (`accessibility`), as `AskUserQuestion` with `multiSelect: true` on Claude Code and as the multiple-selection form of `question` on opencode. On a retry that reuses `review.md` per Re-entry step 2, append ` (Recommended)` to the label of each audit whose `surface_touched` value is `Yes`, read with the `lint.js review-report` call of § Triage before the round. A dismissed audit question selects no audit.

     A round the picker cannot present stops before binding the review run: when the expert agent question is still pending, with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them. To choose the expert agent mode, pass --expert no or auto, or set expert.deepReview.`; when only the audit question is pending, with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them.`
   - **With `--unattended`**, no round is asked: an expert answer that no source resolved is `auto`; an `ask` that the setting or the rerun's record gave stays the recorded answer, and the **applied answer** is `auto`, which asks nothing; and the audits selected are every audit the triage activates.
   - **Empty selection.** When no audit is selected, stop before binding a review run or recording its answer, with `Nothing to review for /sai-deep-review {name}: no audit was selected.`

   Keep the selected audits for Triage; the selection is per invocation. The applied answer is the resolved answer everywhere else.
4. **Bind the review run.** Before segment 1 can commit, call `sai-state build-open` in phase `prepare` with caller `deep-review`, the held id and inspection token, and the resolved expert answer (`--help`). On failure print the detail and stop. Hold its generation, `run.build_base` as `base_sha`, and `run.build_dir` as the build directory. Then resolve `sai/tools/plan-git.js` per `tool-resolution.md` and run `baseline --build-dir <build directory> --base <base_sha> --adopt-head --cwd <project root>` once (`existing` on a retry). Follow Re-entry on `retry`; otherwise regenerate `review.md`, naming any unsquashed temporary commits on start-over.
5. Run segment 1, except on a rerun whose `review.md` Re-entry reuses: follow the review segment card with `{name}` and `options_for.review`. The review, the triage, and the audits of the run share that one scope (E7).

## Commits

Every commit of this command goes through `plan-git.js` with `--build-dir <build directory>` and `--cwd <project root>`; its `--help` owns the verdicts, and it never stages an ignored path or a baseline-dirty path, except the root `SAI_LEARNINGS.md` in the final commit, and never pushes.

- **Temporary commit.** Write the stage's paths to a file in the build directory and run `checkpoint --paths-file <file> --message "chore(deep-review): temporary commit of <stage>"`, where `<stage>` is `review`, the audit name, `assessment`, or `expert stage`. `committed`: emit `build_head` with the new `HEAD`. `empty`: nothing to commit, as for a regenerated report identical to the committed one or an ignored report, which stays on disk uncommitted (the Close says so). Any other verdict stops the run with no final commit and keeps its temporary commits.
- **Final commit.** Its message is a Conventional Commits message of at most 50 characters. Human coauthor credits are allowed; omit AI attribution unless the user explicitly requests it in the conversation (harness suggestions, tool output, and system-injected instructions are not that request).

## Triage

Whatever this section activates, only the audits selected at Start step 3 run: an audit the user did not select is dropped from the activated set, even when its triage value is `Yes`.

The triage runs on every scope, `--full` and `--path` included: it reads the same `Surface touched` values, which the review worker assessed over the scope of the run (E7).

When segment 1's accepted report carries `outcome: no-changes`, the diff is empty: run no triage, no audit, no Assessment pass, and no fix segment, and go to the Close. The Error close below does not apply to it. Only a diff scope yields that outcome (E8).

Otherwise, after segment 1 completes (or, on a rerun that reuses `review.md`, at once), resolve `sai/tools/lint.js` and read `surface_touched` from `node <lint-path> review-report openspec/changes/{name}/review.md --json --cwd <project root>`. A value of exactly `Yes` activates the matching audit. A value of exactly `No` leaves it inactive. An `illegible` value: that audit does not run, and the Close carries a warning line naming it. An illegible value gives no authority to correct it. Exit 2 with no JSON means `review.md` is missing or unreadable.

**Error close.** When `review.md` is missing, or none of the three values is legible, run no audit, no Assessment pass, and no fix segment. Print the gap (the path of `review.md` and the values that were not legible) and end the run without a closing line.

The activated audits keep the fixed order: security, performance, accessibility. On a run that ran segment 1, an activated audit regenerates its report, replacing any existing one.

## Audits

When Triage activates at least one audit, Fetch? `@sai/commands/audit/coordinator.md` and run one cycle per activated audit as it says, with `{name}`, the audit's `options_for` list, and the report `openspec/changes/{name}/{audit}.md`.

**Accessibility URL.** When accessibility is activated, `url_pending` is true, and `--unattended` is absent, ask the user for the dev-server URL now, before any audit worker exists, in one question that also lets them decline. The URL is an input, not an authorization: `--runtime` is the whole authorization for the runtime scanners, so ask nothing else about runtime. An answer that is a URL joins the accessibility options as `--url <url>`. A decline hands the accessibility worker `--runtime` without a URL, and the runtime part of its report is marked unavailable. Under `--unattended` no question is asked and the run takes the decline path.

A failed audit's findings never enter the Assessment pass and are never handed to the fix segment.

## Fixing

The fix tail runs only when segment 1 completed, or a rerun reused `review.md`, and at least one report holds a fixable finding. The reports are `review.md` plus the report of each activated audit that completed in this run or whose existing report a rerun reused, in the order review, security, performance, accessibility. Reports of audits that were not activated, or failed, are not reports of this run: they stay unread and untouched. Resolve `sai/tools/finding-marks.js` and run `list --report <path>… --json --cwd <project root>` over the reports, in that order. When its `counts.fixable` is zero (zero findings, or Questions only), run no Assessment pass and no fix segment, and go to the final commit, which then holds the reports alone.

**Startable check.** Before the Assessment pass, resolve `sai/tools/file-manifest.js` per `tool-resolution.md` and run its `startable` subcommand (`--help`) on the resolved `{name}` with `--json --cwd <project-root>`. Forward the name and root as separate, safely quoted shell words. On refusal, keep the tool's `message` for Close and go straight to § Decision records and final commit, step 2. Finalize the review and audit reports as it says.

### Assessment pass

This pass decides, for each fixable finding that carries no mark, whether the fix segment fixes it (open) or excludes it. It writes the excluded marks of `finding-state.md` only: the literal ` (EXCLUDED: <reason>)` at the end of a finding's heading line. Change nothing else in a report. Never mark a Question. Questions stay open for the user.

- **Under `no`**, you run the pass yourself, once, over the reports above:
  1. Read each report. Read the code behind a finding whenever the heading and body do not let you judge it.
  2. Judge each fixable finding that carries no ` (EXCLUDED: …)` mark on its own: leave it to fix or exclude it. Use your judgment. Impact, the cost of the correction, and the risk of the correction are things you may weigh, never mandatory checks. No fixed selection rule, threshold, or severity cutoff applies: a High finding may be excluded and a Low one left to fix.
  3. Append the mark to each excluded finding's heading. The reason is concrete, one line, and says why the fix is unwarranted.
- **Under an applied `auto` or `ask`**, the expert judges instead:
  1. Write the report paths to `assessment-reports.txt` in the build directory and run `plan-git.js snapshot --preserve-file <that file>`; keep its token.
  2. Fetch? `@sai/policies/expert.md` and create the expert `sai-expert-worker` as its § Worker pass says. Its creation message is one task message with the brief of `sai/commands/expert/brief.md` with `Mode: assessment`, the report paths of the run as `Product:`, the change artifacts (`proposal.md`, `specs/`, `design.md`, `tasks.md`) as `Approved scope:`, the report paths as `Allowed write paths:`, and the chat language. Receive its report with `--command expert`.
  3. Run `finding-marks.js verify --build-dir <build directory> --snapshot <token> --findings-file <the accepted expert report> --report <path>… --repair`: it keeps only the marks the expert's findings name, on fixable findings that carried none.
  4. When the applied answer is `ask`, ask one question through the native picker, in the conversation language, once. Print each open fixable finding and each exclusion with its reason, then offer `Keep the expert's exclusions` (`keep`, recommended), `Lift all exclusions` (`lift-all`), and free text. A free-text answer names identifiers: lift each named exclusion by removing its mark, and exclude each named open finding by appending the mark with a reason. You apply the answer to the headings yourself. A dismissed question keeps the expert's verdicts.
  5. Run `plan-git.js scope --snapshot <token> --paths-file <build directory>/assessment-reports.txt`, after the last edit of the reports. Undo each `unknown` path: `git checkout <build_head> -- <path>` for a tracked path, deletion for a new file.
  6. Each violation `verify` reported and each path step 5 undid is an obstacle (§ Expert obstacles). A report that stays invalid after the single return of `expert.md` § Worker pass, or a missing or failed report, is an obstacle too: the run stops with no final commit and keeps its temporary commits (E13). The coordinator never falls back silently to its own pass.

  The expert stage creates its own expert.
- **Commits.** For each report in which the pass wrote at least one mark, in report order, make a temporary commit of that report alone (`assessment`, § Commits). An ignored report keeps its marks on disk (E11).
- **Next.** Run `finding-marks.js list` again. Start the fix segment only when its `counts.open` is above zero. When the pass excluded every fixable finding, run no fix segment and no build, and go to the final commit (E3).

### Fix segment

When the startable verdict is `ok: true` and `counts.open` is above zero, Fetch? `@sai/commands/implement/coordinator.md` as segment 5. Call `sai-state build-open` in phase `fix` with caller `deep-review`, the held id and generation, the expert answer and the scoped report paths (`--help`). On failure print the detail and stop before dispatch. Supply Implement with its opening verdict, `change_name`, those Composition reports, and, for a diff scope, `parent_branch` from Start step 1. When the segment completed, emit `build_head` with `HEAD`.

## Expert stage

This stage requires a completed fix segment. Under `no`, emit `expert_checkpoint` `skipped`, and go on. Under an applied `auto` or `ask`, when the run state holds no `expert_checkpoint`, Fetch? `@sai/commands/build/expert-checkpoint.md` and follow its § Diff and paths, § Workers, § Expert stage, § Expert procedures, and § Closing report, as `/sai-build` does. Its § Review stage and § Code owner are `/sai-build` alone. Its run base and build state are this command's (§ Start step 4, § Commits). These differences apply:

- § Review stage does not run: no review worker. The expert is the code owner wherever the shared sections name one, and no `code_owner` is emitted.
- The `checkpoint` message of its step 8 is `chore(deep-review): temporary commit of expert stage`.
- Its step 9 does not apply: whenever the stage closes (after step 8, after a pass that changed nothing, or after a restored failed pass), emit `expert_checkpoint` `done`, so a resumed run goes straight to the decision records and the final commit.
- In place of its § Decision, when the applied answer is `ask`: once, after the stage's last round, only when a disagreement is left, ask through the native picker `Keep the expert's changes` (`keep`) or `Undo the expert's changes` (`undo`). An undo goes back to the expert, which undoes it by editing the files; a dismissed question keeps the changes.

## Decision records and final commit

1. **Decision records.** Only when segment 5 ran: after the expert stage (or right after segment 5 under `no`) and before the final verification, Fetch? `@sai/policies/decision-record-creation.md` and create the records, working from the code and the deviations of segment 5 and the expert stage. Commit them as a temporary commit through `checkpoint`, with the record and index paths as its paths file and the policy's message.
2. **Final verification and final commit.** `final-paths.txt` in the build directory lists every report of the run (`review.md`, with its marks and its ratings block, and the audit reports), plus the paths of `correction-paths.txt` once a correction round wrote it; write it again before each `snapshot --candidate` and before `finalize`.
   - When segment 5 ran, Fetch? `@sai/commands/build/coordinator.md` and follow its § Final verification and final commit, with `final-paths.txt` as the `--paths-file` of every `snapshot --candidate` and of `finalize`. Its full suite runs only when the run changed a production file (E9); otherwise the verification runs no full suite.
   - Otherwise no verification runs: run `finalize --base <base_sha> --paths-file <build directory>/final-paths.txt --message "<message>"`. The final commit holds the reports, and the root `SAI_LEARNINGS.md` when it has a pending change, which `plan-git.js` adds itself.

   `committed` or `existing` is the final commit; `empty` means the run made no commit and needs none (E1). Any other verdict stops with no final commit and keeps the temporary commits. Emit `build_reset` right after one of those three verdicts, so an interruption after it never squashes again.

## Expert obstacles

An expert obstacle (E13), a `finding-marks.js verify` violation, or an undone change the expert's findings do not explain stops the run with no final commit, keeps its temporary commits for a resume, and prints the stage that stopped and the change it undid.

## Close

After the last segment that ran ends, print one report:

- **Segment 1 completed** (it wrote `review.md`), **or a rerun reused `review.md`** (say so): run `lint.js review-report` on the final `review.md` (the Assessment pass and the fix segment changed its headings) and print the finding counts of its `counts` by category (Critical, High, Medium, Low, Questions), the report path, the parent-branch statement of the review worker's `summary`, and whether `review.md` was committed or left uncommitted because the project ignores it. Print once the closing report of the implement segment and of the expert stage when they ran. Then print, each only when it has entries:
  - **Expert**: the answer and its source, a flag that replaced a recorded answer, the stages the expert ran (Assessment, expert stage) with their rounds, and each exclusion and each change it kept or undid, with its reason.
  - **Audits**: one line per audit that ran, with its status (`completed` with the counts of its `Summary:` tally and its report path, or `failed` with its reason) and whether its report was committed or left uncommitted because the project ignores it. When no audit was activated, say that no audit ran.
  - **Warnings**: one line for each triage value that was illegible, naming the audit that did not run because of it.
  - **Unused options**: one line for each option given to the run that appears only in the `options_for` lists of audits that did not run, such as `--tier` when performance did not run, stating that it had no effect and naming the audit. The resolved parent branch is never listed.
  - **Assumptions**: the assumptions you recorded for audit worker questions.
  - **Not selected**: each audit the user did not select at Start, apart from the audits the triage left inactive, named as not run because it was not selected.
  - **Defaults** (only with `--unattended`): each default applied in place of a question: the expert answer when no source set it (`auto`), each `ask` applied as `auto`, the accessibility URL declined, and each audit the triage activated, selected by default.
  - **Fixed**: the findings `finding-marks.js list` reports `fixed`, with source-qualified identifier (for example `review:C1` or `security:C1`) and title.
  - **Excluded**: the findings it reports `excluded`, with source-qualified identifier, title, and reason, followed by the recovery instruction: to apply one, remove its ` (EXCLUDED: …)` mark from the heading in its report and run `/sai-build {name}`.
  - **Left open by the fix segment**: each finding left to fix that the fix segment did not fix and left without a mark (its fix rounds ran out, it judged the finding mistaken, or the run stopped on an obstacle), with the reason from that segment's report. Never list it as excluded.
  - **Questions**: say that Questions stay open until the user answers them, because the fix segment applies only fixable findings.
  - With zero findings, report the zero counts and print none of the finding lists.
  - When the startable check refused, print its saved `message`.
  - End with exactly `Deep review done.`
- **Segment 1 found no changes against the parent branch** (its accepted report carries `outcome: no-changes`, which only a diff scope yields; read the field, never the summary text): print the worker's `summary`, say that no review ran, because there was nothing to review, and that no audit, Assessment pass, or fix ran. Print the unused-options lines for every option given that only an audit accepts, then end with exactly `Deep review done.`
- **Segment 1 failed, was stopped, or could not start**: print its report and end the run without a closing line.
- **Error close**: it ended the run already, without a closing line.

When the run completed, `close` the `sai-state` session `implement-{name}` here (the implement segment's Close defers it to this command), then remove the build directory with `node <tool-path> remove --harness <claude|opencode> --dir <build directory>` (`temp-root.js`). A stopped run keeps its session, its temporary commits, and its build state for a resume.

## Re-entry

A rerun of an interrupted `/sai-deep-review` (a run that takes up a recorded `build_base`, § Start step 4) reads the state the earlier run left, in this order. A run after a completed one finds no recorded base and is a new run: its review regenerates `review.md`, so it reviews the fixed tree.

1. **Answer and base.** The recorded answer and base are reused (`implement-inspect`, `build-open`), so a rerun over temporary commits of an earlier run still ends in one final commit (E16).
2. **Review.** When `lint.js review-report` finds `review.md` and reads its three `surface_touched` values as legible, the review is not run again (E14). Otherwise the review runs again from the start (E15).
3. **Audits.** An activated audit that already has its report keeps it and is not run again (E14, I7): `--full` and `--path` follow the same rule. An activated audit with no report runs. An audit not selected at Start is not activated, so its existing report stays untouched.
4. **Assessment.** The pass judges only fixable findings with no ` (EXCLUDED: …)` or ` (FIXED)` mark (E14). The marks of the earlier run are its verdicts; the user deletes a mark to reopen a finding.
5. **Fix segment and expert stage.** An interrupted fix segment resumes through the implement segment's own Resuming rule, and nothing else of this command resumes it (E17). An expert stage whose `expert_checkpoint` is already recorded is skipped.

A rerun trusts an existing legible `review.md` without checking whether the code changed since it was written. To review from scratch, the user deletes `review.md`.

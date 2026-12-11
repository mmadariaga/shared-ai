# `/sai-deep-review` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/finding-state.md`
Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, § The switch, § Arm, wake, and window, § Retire at terminal output, § Warming diagnostic, and § Dispose. The Hand-off wait, Stop your own wait, and Duplicate signal sections stay out of this load.
Fetch `@sai/policies/stage-machine-steps.md` for the step machine this command drives.
Fetch `@sai/policies/worker-report-transport.md` and follow its receiver side for every audit report.
Fetch `@sai/policies/adversarial-expert-review.md` and read its § The answer and § Deep review.

You chain the segments of one deep-review run in a single session. The invocation carries one string, `arguments_value`: an optional change name and the options of step 1 of Start.

## Goal

Review a change, audit the areas the review flags, let an adversarial expert decide which findings get fixed, fix those, and have the expert review the build of those fixes in bounded feedback rounds, with no human in the loop. The run ends in one final local commit that squashes every commit it made. An interrupted run resumes from the reports and temporary commits it already has. The run asks the user at Start only, in one round (Start step 3), and afterwards only the questions its answer asks (`ask`) and the questions its segments define; under `--unattended` it asks nothing from Start to Close.

Commits are local only and nothing is pushed. Only the implement fix segment changes code; the expert stage changes it only through the build worker's answers to the expert's changes.

## Segments

1. Review segment: Fetch `@sai/commands/review/coordinator.md` and follow it exactly as the first segment. It resolves the change, reviews the scope of the run in a fresh worker, and writes `review.md`. It fixes nothing. Its closing line `Review done.` is replaced by this command's.
2. Triage: read the audit activation from `review.md` (see Triage).
3. Audits: the audits the triage activated run in parallel, each as one cycle of `sai/commands/audit/coordinator.md` (see Audits).
4. Assessment pass: the expert (or, under `no`, this coordinator) decides which fixable findings the fix segment fixes and which it excludes (see Assessment pass).
5. Implement segment: follow `sai/commands/implement/coordinator.md` exactly as the fix segment (see Fix segment). It starts only when the Assessment pass leaves at least one finding to fix.
6. Expert stage: under `auto` or `ask`, the expert reviews the build of segment 5 against the build worker (see Expert stage).
7. Decision records and final verification: create the decision records, verify the build, and make the final commit (see Final commit).

No review or audit runs after the fix segment: the next `/sai-deep-review` run reviews the fixed tree.

Each segment disposes its own workers when it ends, as `worker-lifecycle.md` says, except the build worker that segment 5 hands to the expert stage under `auto` or `ask`, which that stage disposes when it closes. An audit worker is disposed as soon as it returns its `completed` or `failed` result, before its report is verified, as the audit coordinator's Close says, and in any other end of its cycle (budget exhausted, a stop); a worker paused on a question for the user stays alive until the answer, and one whose question is dismissed is disposed. A segment starts only when the previous one completed. When segment 1 or segment 5 ends blocked (an escalation the user did not resolve), stopped, or with a failed precondition, print its report and end the run without a closing line, and do not start any later segment. Under `--unattended` no escalation of segment 1 or segment 5 reaches the user: take the path of an escalation question dismissed without an answer (a stop), print the segment's report with one line naming the escalation that `--unattended` stopped at, and end the run without a closing line, keeping its temporary commits for a rerun.

**Chat language.** Resolve `project-settings.js` per `tool-resolution.md` as `<project-settings-path>`. Before the first explanatory message or worker dispatch, run `node <project-settings-path> get explore.chatPublicLanguage --json --cwd <project-root>` once, unless the session already holds a resolved chat language for this invocation (`public-chat.md` § Chat language applies).

## Start

1. Drop every `--fast-track` token from `arguments_value`, silently: the command already runs with no human in the loop. Fetch `@sai/commands/review/options.md`, `@sai/commands/security/options.md`, `@sai/commands/performance/options.md`, and `@sai/commands/accessibility/options.md`. The options this command accepts are exactly the union of the options those four files declare, plus `--expert-review [no|auto|ask]` and `--unattended`, a bare flag this command owns; this command keeps no list of its own, and it never forwards `--unattended` or `--expert-review` to a segment. A token that starts with `--` is an option, and an option that takes a value consumes the next token as its value, except `--expert-review`: it takes its value in the attached `--expert-review=<value>` form, or consumes the next token only when that token is exactly `no`, `auto`, or `ask`; otherwise it is bare, means `auto`, and leaves the next token in place. Another `--expert-review` value, or a second `--expert-review`, ends the run with `Cannot start /sai-deep-review: --expert-review takes no, auto or ask.`, writing nothing. A second `--unattended` is an unknown or malformed argument. `--full` together with `--parent-branch` (either order, either form) ends the run with `Cannot start /sai-deep-review: --full takes no --parent-branch.`, writing nothing: `--full` would have no effect, and the run would look as if the whole project had been reviewed (E9). `--unattended` together with an explicit `ask` of `--expert-review` (the separate or the attached form) ends the run with `Cannot start /sai-deep-review: --unattended takes no --expert-review ask.`, writing nothing; an `ask` that the setting or a rerun's record gives is not explicit, and step 3 applies it as `auto`. The one token left over, when there is one, is the change name. An unknown option, a second leftover token, an option without its value, or a value outside the set a declaration lists prints this and ends the run, writing nothing: `Cannot start /sai-deep-review: unknown or malformed argument '{token}'. The parent branch is passed as --parent-branch <branch>.`
2. Resolve the change name as segment 1 does (its own Start), and keep it for the rest of the run as `{name}`.
3. **Start round.** First, when the `implement-run@1` session of key `implement-{name}` exists, emit `status` to it, whatever the arguments; the read writes nothing. A `build_owner` of `build` in that read means an interrupted `/sai-build` holds the session: end the run before any question, writing nothing, with `Cannot start /sai-deep-review: an interrupted /sai-build of {name} holds its build state; rerun /sai-build {name} to finish it.` Then resolve the expert review answer by `sai/policies/adversarial-expert-review.md` § The answer, with `expertReview.deepReview` as its setting and the `--expert-review` argument as its first source. Its second source is the answer a rerun recorded: the `expert_review` field of that read. Print the setting's `warnings` verbatim whenever you read it, and one line naming the answer and its source when a source answers. Then:
   - **Without `--unattended`**, ask one round of `sai/policies/question-rounds.md` with two independent questions, in the chat language, through `AskUserQuestion` on Claude Code and `question` on opencode, the same text and options on both:
     - the expert review question, only when no source above resolved the answer: the options of § The answer's Start question, `No` (`no`), `Yes, decide the corrections` (`auto`), and `Yes, ask me before keeping them` (`ask`). A cancelled or dismissed expert question is `no`.
     - the audit question, always: a multi-select of `Security` (`security`), `Performance` (`performance`), and `Accessibility` (`accessibility`), as `AskUserQuestion` with `multiSelect: true` on Claude Code and as the multiple-selection form of `question` on opencode. On a rerun that reuses `review.md` (the session's `status` holds a `build_base` an earlier run recorded that is still an ancestor of `HEAD`, and `openspec/changes/{name}/review.md` exists with its three `**Surface touched:**` values legible, as Re-entry step 2 says), append ` (Recommended)` to the label of each audit whose value is exactly `Yes`; a new run marks none, because it has no triage yet. A cancelled or dismissed audit question selects no audit.

     A round the picker cannot present ends the run before anything is written with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them.`
   - **With `--unattended`**, no round is asked: an expert answer that no source resolved is `auto`; an `ask` that the setting or the rerun's record gave stays the recorded answer and is applied as `auto` by the Assessment pass and the expert stage, which ask nothing; and the audits selected are every audit the triage activates.
   - **Empty selection.** When no audit is selected, the run ends here, before anything is written and before the answer is recorded, with `Nothing to review for /sai-deep-review {name}: no audit was selected.`

   Then create or continue the `implement-run@1` session of key `implement-{name}` as `sai/commands/build/coordinator.md` § Expert review answer and § Build state say, and record the answer there with `emit <id> implement-run@1 --set kind=expert_review --set value=<no|auto|ask>`. The machine takes this record, and the build fields of step 4 and every later `build_head`, before any `start`: emit no `start` here, because segment 5 opens the implement run. The segment-5 implement run reuses that session, so the answer is never asked again. Keep the selected audits for Triage; a rerun asks the selection again, because it is per invocation.
4. Record the squash base before segment 1 commits anything: when `build_base` is not recorded, emit `build_base`, `build_dir`, and the dirty baseline as `sai/commands/build/coordinator.md` § Build state (step 2) says, with `build_owner` `deep-review` (`--set kind=build_owner --set value=deep-review`), a start-over included. A recorded `build_base` is the base of this run, even on a rerun; a rerun whose base is no longer an ancestor of `HEAD` starts over as that section's step 3 says, naming the earlier temporary commits in the closing report. The run is a **rerun** when it takes up a `build_base` an earlier run recorded (that run stopped before its final commit, which emits `build_reset`): follow Re-entry. Any other run, including one that starts over, is a new run, and its segment 1 regenerates `review.md`.
5. Run segment 1, except on a rerun whose `review.md` Re-entry reuses, with `arguments_value` set to the change name followed by `{options-for-review}`. `{options-for-X}` is the possibly empty list of the options that `sai/commands/X/options.md` declares, in the order and with the values the user wrote them. The review receives the scope options as given (`--full`, `--path`, `--parent-branch`), so the review, the triage, and the audits of the run share one scope (E7). Segment 1 commits `review.md` as a temporary commit with the subject `chore(deep-review): temporary commit of review`, and emits `build_head` with the new `HEAD` (`sai/commands/build/coordinator.md` § Build state).

Report the options aimed only at an audit and given to a run in which that audit did not run, as the Close says.

## Triage

Whatever this section activates, only the audits selected at Start step 3 run: an audit the user did not select is dropped from the activated set, even when its triage value is `Yes`. Under `--unattended` the selection is every audit this section activates.

The triage runs on every scope, `--full` and `--path` included: it reads the same `Surface touched` values, which the review worker assessed over the scope of the run (E7).

When segment 1's accepted report carries `outcome: no-changes`, the diff is empty: run no triage, no audit, no Assessment pass, and no fix segment, and go to the Close. The Error close below does not apply to it. Only a diff scope yields that outcome (E8).

Otherwise, after segment 1 completes (or, on a rerun that reuses `review.md`, at once), read exactly three values from `openspec/changes/{name}/review.md`: the `**Surface touched:**` field under each of `## Security Surface Triage`, `## Performance Surface Triage`, and `## Accessibility Surface Triage`. A value of exactly `Yes` activates the matching audit. A value of exactly `No` leaves it inactive. Any other value is illegible: that audit does not run, and the Close carries a warning line naming it. An illegible value gives no authority to correct it.

**Error close.** When `review.md` is missing, or none of the three values is legible, run no audit, no Assessment pass, and no fix segment. Print the gap (the path of `review.md` and the values that were not legible) and end the run without a closing line.

The activated audits keep the fixed order: security, performance, accessibility. On a run that ran segment 1, an activated audit regenerates its report, replacing any existing one. On a rerun (see Re-entry), an inactive audit never touches its existing report, and an activated audit that already has its report keeps it.

## Audits

Read `sai/commands/audit/coordinator.md` by section with the fetch tool in path mode: its Start (steps 5 and 6), The worker, and Close sections. Read its Obstacles section only when an obstacle occurs. For each activated audit, run the cycle that file defines (its steps 5 and 6 of Start, and its The worker, Close, and Obstacles sections), with `command_name` set to the audit and these values in place of its Start steps 1 to 4, which this command has already done: the change is `{name}`, the options are `{options-for-audit}`, and the report is `openspec/changes/{name}/{audit}.md`.

**Accessibility URL.** When accessibility is activated, the run has `--runtime`, the run has no `--url`, and `--unattended` is absent, ask the user for the dev-server URL now, before any audit worker exists, in one question that also lets them decline, as that coordinator's step 4 describes. An answer that is a URL joins the accessibility options. A decline hands the accessibility worker `--runtime` without a URL, and the runtime part of its report is marked unavailable. Under `--unattended` no question is asked and the run takes the decline path. Without `--unattended`, after this point only a worker question that nothing answers and whose answer would change a report can reach the user, and it pauses only its own audit (see below).

**Parallel cycles.** Fetch the binding of each activated audit, `@sai/orchestration/workers/bindings/{audit}-worker.md`, and use it. Create each activated worker through its binding (its route query first), all creations in one same-turn batch, each carrying only the ready prompt; on opencode each creation is a `subagent` call with `background: true`. Each activated audit cycle opens its own report directory (step 6 of that Start) before its worker exists, and its task message opens with that directory's `--report-dir` line. Send the task messages, and every later message to a worker, the same way. On opencode track each worker by its own `sessionID` and match each completion notification to its worker by that `sessionID`, in any arrival order. Each cycle keeps its own `sai-state` session (key `{audit}-{name}`) and its own step machine `{audit}-steps@1`. The audit workers run in parallel; you do not. You validate every audit report (each against the report directory and the `--command` of its own audit) and issue every `sai-state` call and every commit one at a time, in the fixed order security, performance, accessibility, among the reports that are ready, passing each progress report's reference unchanged to `node <sai-state-path> emit --note "advance the audit step" <id> {audit}-steps@1 --progress --report-dir <report directory> --report-file <path> --report-hash <sha256>`, and you commit each verified report alone, with only its own path, under the Commit rule of that coordinator, with the subject `chore(deep-review): temporary commit of {audit}` in place of its examples. After each commit emit `build_head` with the new `HEAD`.

**Differences from the standalone audit.**

- A worker `needs_input` report is answered by you when the change, its artifacts, or the repository answer its `question`: send the answer to the same worker and keep it as an assumption for the Close. When nothing answers it and the answer would change the report, put it to the user through the native picker, with options you write that each name a different way forward, as that coordinator's The worker section says. Only that audit's cycle waits for the answer: keep driving the other cycles meanwhile. Under `--unattended` no question reaches the user: answer every such question with your best reading and keep it as an assumption. When several questions are pending, ask them one at a time in the fixed order security, performance, accessibility. A question whose answer would not change the report is answered with your best reading and kept as an assumption.
- Each audit cycle waits for its worker's result as `worker-report-receiver.md` § Undelivered reports says (watch the report directory and receive each reference with `receive`), with one watch per cycle on that cycle's own report directory and its own writable paths (that audit's report and scratch folder only): a report found there belongs to that cycle's worker, and you process it in the fixed order of this command's `sai-state` calls and commits.
- A worker that returns an accepted `failed` report, or an obstacle (a report that does not validate included) whose budget of 3 attempts is exhausted, does not close the run and does not escalate. Record that audit as `failed` with its summary or last obstacle, commit nothing for it, and leave any earlier report of that audit as it was. The other audits finish.
- The closing line `{Audit} audit done.` and each cycle's own closing report are replaced by this command's Close. The `sai-state` session of a cycle is closed when that cycle ends, and so are its report directory (`node <transfer-path> close --note "close the report directory" --dir <report directory>`) and its scratch folder when the cycle ended with its report verified and committed or left on disk; a cycle recorded as `failed` keeps it.

A failed audit's findings never enter the Assessment pass and are never handed to the fix segment.

## Fixing

The fix tail runs only when segment 1 completed, or a rerun reused `review.md`, and at least one report holds a fixable finding. The reports are `review.md` plus the report of each activated audit that completed in this run or whose existing report a rerun reused, in the order review, security, performance, accessibility. Reports of audits that were not activated, or failed, are not reports of this run: they stay unread and untouched. Fixable, open, and Question mean what `finding-state.md` says. When no report holds a fixable finding (zero findings, or Questions only), run no Assessment pass and no fix segment, and go to the final commit, which then holds the reports alone.

**Startable check.** Before the Assessment pass, check that `openspec/changes/{name}/` has `proposal.md`, `tasks.md`, and either at least one file under `specs/` or a `.openspec.yaml` that sets `skip_specs: true`. When any is absent, run no Assessment pass and no fix segment, write nothing more, and carry on to the Close, which prints `Cannot start /sai-build for {name}: missing {list of the absent items}.` after the summary. The review and the audits stay done, and the final commit holds their reports.

### Assessment pass

This pass decides, for each fixable finding that carries no mark, whether the fix segment fixes it (open) or excludes it. It writes the marks of `finding-state.md` only: the literal ` (EXCLUDED: <reason>)` at the end of a finding's heading line. Change nothing else in a report. Never mark a Question. Questions stay open for the user.

- **Under `no`**, you run the pass yourself, once, over the reports above:
  1. Read each report. Read the code behind a finding whenever the heading and body do not let you judge it.
  2. Judge each fixable finding that carries no ` (EXCLUDED: …)` mark on its own: leave it to fix or exclude it. Use your judgment. Impact, the cost of the correction, and the risk of the correction are things you may weigh, never mandatory checks. No fixed selection rule, threshold, or severity cutoff applies: a High finding may be excluded and a Low one left to fix.
  3. Append the mark to each excluded finding's heading. The reason is concrete, one line, and says why the fix is unwarranted.
- **Under `auto` or `ask`**, the expert judges instead, as `sai/policies/adversarial-expert-review.md` § Deep review (Assessment mode) says:
  1. Copy each report that git ignores (`git check-ignore -q`) into the build directory, so its content survives the pass.
  2. Create the expert `sai-adversarial-expert-review-worker` through `@sai/orchestration/workers/bindings/adversarial-expert-review-worker.md`, with the ready handshake, and open a report directory with `transfer.js open` for the pass. Send one task message: `--report-dir <dir>`, then the brief of `sai/commands/adversarial-expert-review/brief.md` with `Mode: assessment`, the report paths of the run as `Product:`, the change artifacts (`proposal.md`, `specs/`, `design.md`, `tasks.md`) as `Approved scope:`, the report paths as `Allowed write paths:`, the build directory as scratch folder, and the chat language. Receive its report with `transfer.js receive --command adversarial-expert-review` and read no field before it answers.
  3. Check the changes: `git diff --name-only <build_head>` and `git ls-files --others --exclude-standard`, minus the baseline-dirty paths, for any path outside the reports; for each report, `git diff <build_head> -- <report>` (or the comparison with its copy, for an ignored report), for any change other than an ` (EXCLUDED: …)` mark on a heading that the expert's findings name. Undo every other change: `git checkout <build_head> -- <path>` for a tracked path, deletion for a new file, the copy for an ignored report. Each undo is an obstacle the expert's findings do not explain: treat it as an obstacle under § Obstacles below.
  4. Verify each finding of the expert's report against the reports: each names a fixable finding with no mark, and its mark is the one it names. A finding that fails this check is undone with its mark removed and treated as an obstacle.
  5. A missing, invalid, or failed report is an obstacle: the run stops with no final commit and keeps its temporary commits (E13). The coordinator never falls back silently to its own pass.
  6. When `ask` (under `--unattended` an `ask` is applied as `auto` and asks nothing, I6), the reconciliation question after the Assessment of `sai/policies/adversarial-expert-review.md` § Deep review runs once, before any commit of the pass: the user keeps the expert's exclusions, lifts them, or names identifiers to lift or to exclude. You apply the answer to the headings yourself. A dismissed question keeps the expert's verdicts.
  7. Dispose the Assessment expert and close its report directory when the pass ends, in every outcome, as `worker-lifecycle.md` says. The expert stage creates its own expert.
- **Commits.** For each report in which the pass wrote at least one mark, in report order, commit that report alone under the Commit rule of `sai/commands/review/coordinator.md` § Close: check the path with `git check-ignore -q` first, `git add` it alone only when it is not ignored, and `git commit -m "chore(deep-review): temporary commit of assessment" -- <path>`. Emit `build_head` after each commit. When the path is ignored, the marks stay on disk uncommitted and reach the final commit (E11). Never force-add with `-f`, never push, and commit nothing else.
- **Next.** Count the fixable findings with no mark, across the reports. Start the fix segment only when that count is above zero. When the pass excluded every fixable finding, run no fix segment and no build, and go to the final commit (E3).

The assessment keeps no memory of its own, but a rerun reads the marks the earlier run left (Re-entry).

### Fix segment

Follow `sai/commands/implement/coordinator.md` exactly as segment 5, with the change name as `arguments_value` followed by `--expert-review no`. Hand it the reports above as its Composition reports. Right after its Start step 5 opens its run or takes up an interrupted one, record the expert review answer again with `emit <id> implement-run@1 --set kind=expert_review --set value=<no|auto|ask>`: a fresh implement run resets that field (only the build fields survive it), and a rerun reads it there. It applies every open fixable finding of those reports that carries no ` (EXCLUDED: …)` mark, one RED and GREEN cycle per step with its own local commit, marks each finding it fixes, and runs the suites against the baseline it recorded. Its commits are temporary commits: each one advances `build_head`. Under `auto` or `ask` its GREEN worker is kept alive for the expert stage (its Close step 7). It stores the inherent-risk ratings block in `review.md` and makes no ratings commit of its own, and it creates no decision records (its Close step 3 is skipped here): § Decision records and final commit carries both into the final commit. When the segment completed, emit `build_head` with `HEAD`. Its closing line `Implement done.` is replaced by this command's.

An interrupted fix segment resumes through that coordinator's own Resuming rule. Nothing else of this command resumes it.

## Expert stage

Under `no`, emit `expert_review_checkpoint` `skipped`, and go on. Under `auto` or `ask`, when the run state holds no `expert_review_checkpoint`, Fetch `@sai/commands/build/expert-review-checkpoint.md` and follow its § Workers, § Expert stage, § Expert procedures, § Decision, and § Closing report, with these differences from `/sai-build`:

- The build worker is the GREEN worker that segment 5 kept alive. Its product, out-of-product check, and the expert's brief are those of the checkpoint card, with the build directory of `implement-run@1` as scratch folder.
- The review stage of `/sai-build` (its § Review stage) does not run. When the expert stage closes, emit `expert_review_checkpoint` `done` in its place, so a resumed run that holds it goes straight to the decision records and the final commit.
- The expert stage's temporary commit has the subject `chore(deep-review): temporary commit of expert stage`, in place of the subject of the checkpoint card's step 8. Emit `build_head` with the new `HEAD`.
- Under `ask`, the checkpoint card's § Decision asks the reconciliation question once, after the stage's last round, only when a disagreement is left: keep or undo the expert's changes, as `sai/policies/adversarial-expert-review.md` § Deep review says. Under `--unattended` an `ask` is applied as `auto`, and this question is not asked.

Dispose the expert and the build worker as the checkpoint card's § Workers says, in every outcome.

## Decision records and final commit

1. **Decision records.** After the expert stage (or right after segment 5 under `no`) and before the final verification, this command creates the decision records of `@sai/policies/decision-record-creation.md`, working from the code and the deviations of segment 5 and the expert stage. Fetch `@sai/policies/decision-record-creation.md` first when it is not loaded in this session. Leave the records uncommitted: the final commit carries them. A later run does not repeat a record that already cites the change.
2. **Final verification and final commit.** Fetch `@sai/commands/build/coordinator.md` and follow its § Final verification and final commit, with these differences:
   - The verification runs only when segment 5 ran. Under `no` the expert correction rounds of its step 2 do not exist, and a failing verification goes straight to its step 3.
   - Its full suite runs only when the run changed a production file (E9): with an empty diff, no finding left to fix, or fix and expert stages that changed no production file, the verification runs no full suite and its tree-hash skip is not needed. Its correction rounds rerun only the failed tests and the tests related to each correction (E3).
   - Its base is the recorded `build_base` (`base_sha`), so the squash covers the whole run: every temporary commit of the reports, the assessment, the implement segment, and the expert stage.
   - Its staged-change check runs first, on the index as the run left it. After its `git reset --soft <base_sha>` and before its commit, `git add` every report of the run (`review.md` and the audit reports, each checked with `git check-ignore -q` first), the marks, and the ratings block of `review.md`, together with the product paths and the decision records, in place of its add of the correction paths alone.
   - Its commit message is a Conventional Commits message of at most 50 characters. The baseline-dirty paths and `SAI_LEARNINGS.md` stay out of it.
   - When the run had no build and no other commit to squash, the final commit holds the reports alone (E2, E3). When the run had no commit at all (E1), it makes no final commit.
3. Emit `build_reset` right after the final commit, so an interruption after it never squashes again. No push occurs.

## Audit obstacles

An audit worker can fail to reach ready, stay silent, drift, return a report that does not validate, or produce an audit report that fails the Verify check of the audit coordinator. Respond as that coordinator's Obstacles section says, per audit, with its budget of 3 attempts, except that an exhausted budget records the audit as `failed` instead of escalating (see Audits).

An expert obstacle (E13) or an undone change the expert's findings do not explain stops the run with no final commit, keeps its temporary commits for a resume, and prints the stage that stopped and the change it undid.

## Close

After the last segment that ran ends, print the report of each segment. A segment's own closing line is replaced by this command's.

- **Segment 1 completed** (it wrote `review.md`), **or a rerun reused `review.md`** (say so, and print no `## Recommended Audits` block of a segment-1 report it does not have): read `openspec/changes/{name}/review.md` again (the Assessment pass and the fix segment changed its headings) and print the finding counts from its `Summary:` tally by category (Critical, High, Medium, Low, Questions) and the `## Recommended Audits` block of segment 1's report. Then print, each only when it has entries:
  - **Expert**: the answer and its source, the stages the expert ran (Assessment, expert stage) with their rounds, and each exclusion and each change it kept or undid, with its reason.
  - **Audits**: one line per audit that ran, with its status (`completed` with the counts of its `Summary:` tally and its report path, or `failed` with its reason) and whether its report was committed or left uncommitted because the project ignores it. When no audit was activated, say that no audit ran.
  - **Warnings**: one line for each triage value that was illegible, naming the audit that did not run because of it.
  - **Unused options**: one line for each option given to the run that only an audit that did not run declares, such as `--tier` when performance did not run, stating that it had no effect and naming the audit.
  - **Assumptions**: the assumptions you recorded for audit worker questions.
  - **Not selected**: each audit the user did not select at Start, apart from the audits the triage left inactive, named as not run because it was not selected.
  - **Defaults** (only with `--unattended`): each default applied in place of a question: the expert answer when no source set it (`auto`), each `ask` applied as `auto`, the accessibility URL declined, and each audit the triage activated, selected by default.
  - **Fixed**: the findings whose heading carries ` (FIXED)`, with source-qualified identifier (for example `review:C1` or `security:C1`) and title.
  - **Excluded**: the findings whose heading carries ` (EXCLUDED: …)`, with source-qualified identifier, title, and reason, followed by the recovery instruction: to apply one, remove its ` (EXCLUDED: …)` mark from the heading in its report and run `/sai-build {name}`.
  - **Left open by the fix segment**: each finding left to fix that the fix segment did not fix and left without a mark (its fix rounds ran out, it judged the finding mistaken, or the run stopped on an obstacle), with the reason from that segment's report. Never list it as excluded.
  - **Questions**: say that Questions stay open until the user answers them, because the fix segment applies only fixable findings.
  - With zero findings, report the zero counts and print none of the finding lists.
  - When the startable check failed, print `Cannot start /sai-build for {name}: missing {list of the absent items}.`
  - End with exactly `Deep review done.`
- **Segment 1 found no changes against the parent branch** (its accepted report carries `outcome: no-changes`, which only a diff scope yields; read the field, never the summary text): say that no review ran, because there was nothing to review, and that no audit, Assessment pass, or fix ran. Print the unused-options lines for every option given that only an audit declares, then end with exactly `Deep review done.`
- **Segment 1 failed, was stopped, or could not start**: print its report and end the run without a closing line.
- **Error close**: it ended the run already, without a closing line.

When the run completed, `sai-state` session `implement-{name}` is closed here (its completed Close, as `sai/commands/implement/coordinator.md` § Close step 7 defers to this command), and the temporary commits are squashed by the final commit. A stopped run keeps its session, its temporary commits, and its build state for a resume.

## Re-entry

A rerun of an interrupted `/sai-deep-review` (a run that takes up a recorded `build_base`, § Start step 4) reads the state the earlier run left, in this order. A run after a completed one finds no recorded base and is a new run: its review regenerates `review.md`, so it reviews the fixed tree (§ Segments).

1. **Answer and base.** The recorded `expert_review` answer is reused and asked for nothing (§ Start step 3). The recorded `build_base` is the squash base, so a rerun over temporary commits of an earlier run still ends in one final commit (E16).
2. **Review.** When `review.md` exists and its three `Surface touched:` values are legible, the review is not run again (E14). When `review.md` is missing or any of its values is illegible, the review runs again from the start, as today (E15).
3. **Audits.** An activated audit that already has its report keeps it and is not run again (E14, I7): `--full` and `--path` follow the same rule. An activated audit with no report runs. An audit not selected at Start is not activated, so its existing report stays untouched.
4. **Assessment.** The pass judges only fixable findings with no ` (EXCLUDED: …)` or ` (FIXED)` mark (E14). The marks of the earlier run are its verdicts; the user deletes a mark to reopen a finding.
5. **Fix segment and expert stage.** The fix segment resumes through the Resuming rule of the implement segment (E17). An expert stage whose `expert_review_checkpoint` is already recorded is skipped, and the run goes straight to the decision records and the final commit.
6. **Build state.** A recorded `build_head` that differs from `HEAD` is the last temporary commit of the run; a `build_base` that is no longer an ancestor of `HEAD` starts the run over, as `sai/commands/build/coordinator.md` § Build state says.

A rerun trusts an existing legible `review.md` without checking whether the code changed since it was written. To review from scratch, the user deletes `review.md`.

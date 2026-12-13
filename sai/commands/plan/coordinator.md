# `/sai-plan` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/cache-warming.md`
Fetch `@sai/commands/plan/cycle.md`

## Goal

Turn the input of one invocation into the full plan of a change, in a single session: `proposal.md` and `specs/` from the spec segment, then `design.md`, `tasks.md`, and the interface stubs and failing tests of the whole change (the plan tests) from the design segment, each segment checked. When enabled, the expert agent takes over and finishes the whole plan before the plan stage commits it. The command stops before implementation.

Every invocation takes one path: the spec segment, the design segment, then the plan stage and the close. A change document, a change name, the user's feedback, and whatever the change already holds (complete, partial, or left by an interrupted run) are all input to that path, never a reason to skip a segment, refuse the run, or delete anything; the workers keep what is correct, complete what is missing, and apply the feedback. A context compaction inside this invocation is not a new invocation: it resumes (`cycle.md` § Resuming).

The run is done when the plan stage's final verification passed, its final commit is confirmed or the closing report says why none was needed, and the closing line of § Close is printed.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

1. **Separate the input.** Split `arguments_value` into four parts, keeping each verbatim:
   - a pasted change document: everything from its opening `# <title>` line to the end of the string, `---` lines included. Only the words before that line are command options; a flag written inside the document is document text;
   - the primary input: one `https://` URL, the pair `--document-file <path> --document-hash <sha256>` in either order, or a change name;
   - the options: every `--publish` or `--expert` the user wrote in option position (among the arguments, not inside a feedback sentence), each with the word written right after it, whatever that word is, so the tool, not you, judges the value;
   - the feedback: every other word the user wrote with a URL, a document reference, or a change name, inline or on the following lines. A flag that the feedback mentions in prose (`please mention --publish in the docs`) is feedback, never an option, so it never answers a question.

   A `Ready to Propose` block (a `## Ready to Propose` heading, a `--block-file` or `--block-hash` line) is a retired format: print that it is retired and that the change must be crystallized again as a change document, and end the run, writing nothing. For a pasted document, read the `Change name:` value of its `## Change` section, outside fenced code: pass none when it holds none, and every value when it holds several.
2. **Classify it.** Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> plan -- <arguments>`, adding `--pasted-document --change-name <name>` (one `--change-name` per value read) before `--` for a pasted document. The arguments are the options with their words and the primary input, each one single-quoted shell word in the order the user wrote them, with an embedded `'` written as `'\''`; the pasted document and the feedback never go on a command line. Read its result against the request: a word in `unclassified` is feedback you passed by mistake, and a feedback word the tool read as an option or as the input is misread; correct your separation and run it again. `ok: false` ends the run with its `message`, writing nothing. The tool's `--help` gives the forms and fields.
3. **Issue import.** For `form: url`, Fetch? `@sai/commands/plan/issue-import.md` and follow it. It ends the run on a refusal, or it returns `change_name`, `document_file`, and `hash`, which this run uses exactly as a `form: reference` result. The run keeps the URL as its origin for step 6 and the feedback as the user wrote it.
4. **The run's input.** The change is `change_name`, a valid name whether or not `openspec/changes/{name}/` exists. The input is the document (the pasted text, or `document_file` and `hash`) when one came, the feedback when there is any, and what the change already holds. A name alone is valid input: the spec worker judges whether the inputs suffice and asks through the cycle's Questions when they do not.
5. **Open the run** per the cycle's Opening the run. On an opening failure, close the owned issue import directory as § Close directs. Write the feedback verbatim to `feedback.md` in the run directory, replacing any earlier one; without feedback, delete a `feedback.md` that an earlier invocation left there, because only this invocation's words are feedback. Apply the cycle's Resuming rule for a pending escalation.
6. **Start-up questions.** After a successful URL-origin import and a `fresh` opening, ask `issue-import.md` § Start-up questions before the publication answer and before dispatch. URL origin includes an import with feedback.

## Expert agent answer

After the input checks, at the same point as § Publication answer, Fetch? `@sai/policies/expert.md` and follow § The answer with the parsed `expert` value and the open Plan session.

## Publication answer

After Start step 6 and the spec coordinator's document validation, before its first worker, Fetch? `@sai/policies/publication-answer.md` and follow § Resolve the answer with the parsed `publish` value and `plan-run@1`'s `publication` field. Plan accepts `yes` or `no`. Record the resolved choice with `emit <id> plan-run@1 --set kind=publication --set value=<yes|no>` and keep its authorization evidence in `publication-target.json` in the run directory.

A `yes` authorizes only the plan-document commit, non-force branch push, and creation or update of one request on the held target, per `plan/publication.md`. A new request is a draft; an open request keeps its draft or ready state.

**The question.** Use the harness-native picker (Claude Code `AskUserQuestion`, opencode `question`): `Publish a draft PR/MR of the plan for {name} when this run ends? Branch {branch}, remote {remote}. The plan documents are committed, the branch is pushed without force, and a new request is created as a draft or an open request is updated without changing its state.` Options: `Publish draft plan` (`yes`), `Do not publish` (`no`).

## Segments

Run the spec segment, then the design segment, then the plan stage, in every invocation. Only a resumption of this invocation after a context compaction continues from the first segment `cycle.md` § Resuming names as pending, or from the plan stage, without rerunning an accepted segment.

1. Spec segment: Fetch? `@sai/commands/spec/coordinator.md` and follow it exactly as the first segment, handing it the change name, the document or its reference when one came, the `feedback.md` path when the run has feedback, and the research directory for its task message. It validates a document, runs the worker and the checks, and leaves its paths on disk for the plan stage, with no review round and no commit of its own. Resolve the Start answers between its Start step 4 and the creation of its worker.
2. Design segment: When the design segment starts, Fetch? `@sai/commands/design/coordinator.md` and follow it exactly as the second segment, handing it the change name, the same `feedback.md` path when the run has feedback, and the valid research pointers of the cycle's Research hand-over for its brief. Each segment's worker receives the whole original feedback and decides which parts concern its own artifacts; you never filter it, and you never change the source issue or the stored document. Its worker stamps the approval of the specs when it starts: invoking this command approves the specs. It writes the design artifacts and has the plan RED worker write the stubs and the failing tests, and it runs the checks. It makes no commit and no review round of its own.
3. Plan stage: when both segments completed, the coordinator runs the plan stage of § Plan stage: one temporary commit, the expert agent pass over the whole plan, and the final commit. The design worker and the plan RED worker stay alive until that stage closes, because the expert feedback goes to the design worker.

No wrapper is entered again and no approval is asked between segments. The artifacts on disk are the only interface between them. A worker that finds nothing to change reports a normal `completed` with no changed file; the segment's checks still run. The spec segment disposes its worker when it closes, as the cycle's Warm and dispose says under `worker-lifecycle.md`, so no spec worker stays alive when the design segment starts. The design segment's workers are disposed at the close of the plan stage, which is their close point under `worker-lifecycle.md` § Dispose.

## Plan stage: one temporary commit and one expert agent pass

The plan stage runs once, after the design segment completed. Every step of this stage is a same-session action of the coordinator; the segments commit nothing.

On resume, reuse confirmed temporary commits and keep any accepted steps. A new invocation that took up an interrupted run makes a new T1 over the revised tree, on top of the earlier temporary commits, and the expert's later passes diff against that T1; the final squash still resets to `base.txt`. If a pending step needs evidence or a worker you cannot recover through `cycle.md` § Resuming, stop and name the missing prerequisite rather than repeating an accepted step.

1. **Temporary commit T1.** Stage every plan path that is not ignored (`git check-ignore -q` per path, as the cycle's Commit rule says): the documents under `openspec/changes/{name}/` (`proposal.md`, `specs/`, `.openspec.yaml`, `design.md`, `tasks.md`), `GLOSSARY.md` when the spec worker changed it, and every stub and plan test that the plan RED reports list in `changed_files`. Exclude the baseline-dirty paths. Commit them with `git commit -m "docs(plan): temporary commit of the plan" -- <paths>`. When nothing is staged, no commit is made and T1 is the base.
2. **Expert agent of the whole plan.** With `auto` or `ask` and no recorded `expert_checkpoint`, Fetch? `@sai/policies/expert.md` and create and hear the expert through its § Worker pass. The expert takes over and corrects the plan paths (step 1 plus any new tests the expert adds) against `proposal.md`, `specs/`, and the approved design. Its first pass reads the whole plan; every later pass reads `git diff T1 -- <plan paths>` and the untracked files of those paths, and nothing else. No snapshot and no `review-delta.js` tool are used. Under `auto` the expert decides.
   - The expert's changes go to the design worker as one list, one entry per change with its identifier and paths. The design worker answers each entry `accept` or `reject`, with its reason, in `summary`, and changes no file. The expert reads the answers at its next pass and decides again. A test change arrives with the expert's justification and is judged the same way.
   - Feedback runs at most three rounds. After the third round the expert's version stands. When `ask` is the answer and a disagreement is left after the third round, the coordinator asks one question: keep or revert the expert's final corrections of the stage. A revert goes back to the expert, which undoes them by editing the files.
   - **Out-of-path check.** After every expert pass, the coordinator itself reads the diff from the previous temporary commit to the working tree over every path, not only the plan paths: `git diff --name-only <previous temporary commit>` and `git ls-files --others --exclude-standard`, minus the baseline-dirty paths. The previous temporary commit is T1 during the expert pass and T2, when it exists, during the final verification. Any path outside the plan paths goes back to the expert, which undoes that change by editing the file, never by a git restore, and the closing report names it.
   - Each pass writes its findings to `reviews/design-round-{k}.md` in the run directory, with every finding's state (`open`, `fixed`, or `scope`), and ends the file with the line `Summary: High=<n> Medium=<n> Low=<n>`, counting the findings whose state is `open`. The change telemetry reads those counts as the design segment's tally, since the plan stage runs after the design segment starts.
   - Open findings after the third round go to `findings.md` in the run directory and are listed in the closing report; they never escalate.
   - When the expert changes nothing, the stage closes without feedback rounds and without a temporary commit.
   When the checkpoint was unhandled on entry, record it with `emit <id> plan-run@1 --set kind=expert_checkpoint --set value=<done|skipped>`: `skipped` when the answer is `no`, `done` after the expert pass closes.
3. **Temporary commit T2.** When the expert changed any plan path, the coordinator stages the plan paths again as step 1 does, the new test files the expert added included (`git add` them, because an untracked path is unknown to `git commit -- <paths>`), and commits them: `git commit -m "docs(plan): temporary commit of the expert agent pass" -- <paths>`. Otherwise no T2 exists.
4. **Final verification.** On the complete state, from the project root: `openspec validate {name}`; `node <tool-path> {name}` for `check-delta-headers.js`; `scenario-coverage.js change {name} --cwd <project-root>`; the plan test acceptance of the design segment (each plan test exists at its path, carries its scenario title, and is red by assertion unless it is flagged as a regression guard); and the whole-solution compile (`build_command` of `node <tool-path> command --cwd <project-root>`, skipped when `null`, E6). When a check fails and the expert agent answer is `no`, the run stops at once (step 6). Otherwise the expert corrects the failure in at most three rounds, inside the plan paths and under the same out-of-path check; its test changes go to the design worker through the same relay. A failure after the last round stops the run (step 6).
5. **Final commit.** When the verification passes, the coordinator squashes the temporary commits into one: `git reset --soft "$(cat base.txt)"`, then `git add` the plan paths that the verification rounds created, followed by `git commit -m "docs(plan): add the plan for {name}" -- <plan paths>`. When no temporary commit exists and nothing is left to commit, no final commit is made and the closing report says why (the project ignores the paths, or the plan changed nothing). The reset is refused when the index holds a path outside the plan paths: that path is named and the run stops. The change telemetry commit is made afterwards and is not squashed.
6. **Stop on a failed verification.** A verification failure after the expert's last round leaves no final commit, publishes nothing, and stops the run with a `stopped` closing report that names the temporary commits. A retry starts from the last temporary commit.

The design worker and the plan RED worker are disposed when this stage closes, in every outcome, as the cycle's Warm and dispose says.

A segment starts only when the previous one completed. When a segment fails, is stopped, or ends on an unanswered escalation, print its report and take the corresponding close below. A change left with specs and no design continues with `/sai-plan {name}`.

## Close

After the last segment that ran ends, the reports it printed stand as the reports of the run. Each segment's own closing line is replaced by this command's. The plan stage prints its report with them: the expert agent closing lines of `@sai/policies/expert.md` § Closing report, the out-of-path changes it undid, the findings still open after the third feedback round, and the temporary commits that remain when the run stopped. The findings the segments used to report after their own review rounds appear here instead, once, for the whole plan.

**Telemetry.** At close, before publication and any closing line and while the run directory still holds the review round files, Fetch? `@sai/policies/change-telemetry.md` and record change telemetry as it directs, with `--command sai-plan` and `--run-dir` set to the run directory. Its one line, when it has one, comes before the closing line.

**Build hint.** Resolve the build publication flag once for the completed close: read `pr.publishAfterRun` with `node <tool-path> get pr.publishAfterRun --json --cwd <project-root>` (`project-settings.js`, resolved per `tool-resolution.md`); `no` gives `--publish no`, and `yes`, `ask`, an absent key, an invalid value, and a tool that cannot run give the bare `--publish` as a recommendation. The plan's own `--publish` answer never decides this flag. This coordinator prints the only build hint; a failed or stopped run prints none.

- **Both segments completed**: say which artifacts were created or changed, or that the plan needed no change, and close the planning report with exactly this form, replacing `{build_publish}` with the flag § Build hint resolved: ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name} {build_publish}` in a new chat when ready.`` This literal closes the planning report, not the command interaction.
- **A segment failed, was stopped, or ended on an unanswered escalation**: end the run with the reports printed so far and no closing line, and publish nothing.

**Research hand-over.** When the cycle's Research hand-over kept a line (a research directory that could not be opened, or saved research files that were unusable), print it with the reports of the run, before the closing line.

**Publication.** After final verification and the last local commit, the telemetry commit included, a `yes` with a held target reaches publication: Fetch? `@sai/commands/plan/publication.md` and follow it with the change name and authorized target. Print its one-paragraph outcome, or why no target could be authorized, before the closing line. A skipped or failed publication leaves planning completed and any confirmed commit or push in place.

Close the run per the cycle's Closing the run after the closing line.

**Issue import directory.** The `dir` that `issue-import.js plan` opened holds the document every later consumer reads. Close it with `node <transfer-path> close --note "close the issue import directory" --dir <dir>` once the run no longer needs the document: at the run's close in every outcome, or as soon as the run ends earlier. A `--document-file` that the user or another command passed is never yours to close.

# `/sai-merge`

## Command function

Integrates a branch into the current branch: it resolves every conflict by commit intent, repairs ADR/DDR number collisions, checks the integrated files with the tests related to them, and finalizes locally. The command asks only at the start (the branch when it is missing, the method when no flag gives it, and autostash when a rebase or squash meets tracked unstaged changes) and on escalation, when commit intent cannot decide a conflict or an obstacle outlives its budget; otherwise it runs unattended. Nothing is pushed.

## Flags and behavior modifiers

`/sai-merge [<branch>] [--rebase|--squash]`

- `<branch>`: a local branch or an already fetched `origin/<branch>`. Without it the choices include the current branch's upstream and remote default branch when not in `HEAD`. Nothing is fetched. A missing ref stops the run with the cause; an integrated source closes unchanged unless an interrupted run is pending.
- no flag: choose merge, rebase or squash without a recommendation. One picker asks only open questions in order: branch, method, conditional autostash. Claude Code asks for a missing branch in plain text first with fewer than two candidates; opencode keeps one picker. Without a picker the default is merge. Cancellation launches nothing. Every merge stops before its commit for the integrator to finalize.
- `--rebase`: replays the commits of the current branch one by one on top of the selected branch. Conflicts may appear at each commit.
- `--squash`: first turns the commits of the current branch since the merge base into one local commit, then rebases it, so conflicts appear at most once. When both `--rebase` and `--squash` are given, `--squash` wins.

## In detail

The coordinator asks the start questions, launches the operation, the integrator and a reviewer, carries escalations to you, and writes the closing report. One integrator resolves every stop by commit intent, checks deletions and archives and repairs ADR/DDR collisions even after a clean launch, runs selected tests and commits locally. A fresh read-only instance reviews the staged merge or finished rebase before tests. All post-rebase repairs and corrections share one additional local commit.

**Prediction.** After the start answers and before the launch, the tool simulates the integration with `git merge-tree --write-tree`: one step per commit a rebase would replay, one step for a squash, and one for a merge. The simulation changes no working tree, index, or ref. The prediction is advisory: hooks, autostash, and rerere can change what git does, and the real stops govern. The prediction appears only in the closing report, beside the stops that happen. When the simulation cannot run, the run goes on and the report says so.

**Integration.** The criterion for every conflict is commit intent: what each side meant to achieve, judged from its commits and from the specs, ADRs, and DDRs it touched. Declared rules outrank inferred intent. The worker writes each resolution directly, keeps each file's encoding, byte-order mark, and line endings, and leaves no conflict marker. Content that one side deleted or archived stays gone. When commit intent cannot decide between two sides, because they change the same behavior incompatibly, the worker decides nothing and reports the conflict; the coordinator asks you through a picker with options it writes: resolve for either side, leave the merge or rebase in progress, or abort it. It aborts only if you choose that.

**Review.** After the integration, a reviewer reads the final tree against the source branch over every file the run's commits touched, judging duplicated paragraphs, tests the other side already brought up to date, and content one side removed that came back. Its findings go to the worker once, as one list, and the worker corrects each defect. A finding it does not correct is reported with its reason. An intentional repetition stays, with its reason. On a merge the correction joins the merge commit; on a rebase it goes in one additional local commit on top of the rebased branch.

**Tests.** The command resolves one test command before launch through `test-select.js command`. The worker selects only conflicted and corrected files on the final tree. Only production or build/dependency conflicts call for a full suite. A green run is reusable on the same staged tree without unstaged or untracked changes. After one rerun, persistent failures receive one correction. Remaining failures are named without guessing their origin. An ambiguous or unrunnable command or missing suite never blocks finalization: the report explains why verification was unavailable.

**ADR and DDR collisions.** When the source branch adds ADRs or DDRs whose numbers collide with records already in the tree, and the current branch contributes one of the two records, the tool plans the renumbering (letter suffixes in order of introduction date, with every reference to a renamed record) and the worker applies it with `git mv` and the reference edits. Ambiguous references, orphan references, delete/modify conflicts, and records whose introduction cannot be dated are reported and never modified. A collision between two records of the source branch alone is left as it is.

**Authorization.** Only local launch, resolutions (including staging deletions), repairs, corrections, rebase continuation and associated commits are authorized. No push, force or hook bypass. With tracked unstaged changes and no automatic rebase autostash configured, rebase or squash requires consent to `--autostash` before launch. Declining or lacking a picker stops without changes. An unapplied stash stays; the report names it and the recovery command. Unrelated changes stay untouched and unrelated staged content stops the run.

**Interruption.** Invoke the command with the same branch in the same worktree. Git takes precedence over stored progress. A finished rebase can still have review, corrections or tests pending: these resume before the staged-content or already-integrated checks. An operation started outside the command, left by a closed run or started by the previous version stays untouched; the command explains why it stops.

**Closing report.** The report uses the chat language. It names the method, branches, predicted and actual stops, commits, conflict decisions, review outcomes, tests and results (including flaky and persistent failures or why unavailable), collision repairs and open items. For a changed branch it gives the pre-launch `HEAD` and restoration command. If upstream commits were rewritten it warns that the next push needs force. A finalized integration ends with `Merge done.`.

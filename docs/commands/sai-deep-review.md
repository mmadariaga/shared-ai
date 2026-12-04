# `/sai-deep-review`

## Command function

Runs a general review and, based on what it finds, runs the relevant specialized audits in the same run: security, performance, or accessibility. An adversarial expert then decides which findings get fixed, the implement segment fixes them, and the expert reviews that build in bounded feedback rounds. The run ends in one local commit that squashes every commit it made. It runs with no human in the loop. Works in Claude Code and opencode.

## Flags and behavior modifiers

- `--parent-branch <branch>`: the branch the review and the audits compare the change against.
- `--full`: audits the whole repository instead of only the diff.
- `--path <dir>`: audits one path instead of only the diff.
- `--tier backend|frontend|db|queue`: limits the performance audit to one tier.
- `--runtime`: lets the performance and accessibility audits run their read-only diagnostics and browser checks. The flag is the whole authorization: no question asks for it.
- `--expert-review [no|auto|ask]`: how the adversarial expert takes part. `no` runs the coordinator's own Assessment and no expert stage. `auto` runs the expert Assessment and the expert stage without asking. `ask` runs both and asks you once after the Assessment, and once more after the expert stage only when a disagreement is left. A bare `--expert-review` is `auto`. Without the flag, the project setting `expertReview.deepReview` answers, and when that is absent, the command asks at Start. The answer is resolved once and reused on a rerun.
- `--url <url>`: the dev-server URL for the accessibility browser checks. It is an input, not an authorization. With `--runtime`, an accessibility audit that runs, and no `--url`, the command asks you for the URL once, before the audits start, and lets you decline. It is the only question the command asks of its own, apart from the audit-worker question described below.

Write the change name first, then the options, or omit the name to use the only change that has a `proposal.md`; with none or several, the command prints the candidates and stops. Each step receives only the options its own command accepts: the general review takes just `--parent-branch` and always reviews the diff. With `--full` or `--path`, the three audits run after review without consulting its recommendations. If the review finds no changes, the command ends with no audits and no fix even then. An option meant for an audit that did not run has no effect, and the final summary says so. An option that no step accepts stops the command before anything runs. Write the comparison branch as `--parent-branch <branch>`.

## In detail

The command first performs a general review of the complete set of modifications with the review segment, which writes and commits `review.md`. It then checks which areas are actually affected and decides which additional audits make sense.

By default, sensitive data, identity, or permissions may activate security; queries, rendering, and growing workloads may activate performance; interface changes may activate accessibility. `--full` and `--path` override that filtering and activate all three audits, while general review remains diff-scoped.

The general review completes before the specialized audits begin. The activated audits then run in parallel, each as the same cycle that the security segment, the performance segment, and the accessibility segment run on their own. Each audit regenerates its report and commits only that report. If an audit fails or runs out of attempts, the others finish, the summary shows each audit's status, and the findings of the failed audit are not judged or fixed. A question from an audit worker is answered from the change, its artifacts, or the repository when they answer it, and is listed as an assumption in the summary. When nothing answers it and the answer would change the report, the command asks you through the picker; only that audit waits while the others continue. A question whose answer would not change the report is answered with the best reading and listed as an assumption.

Each recommendation must read exactly `Yes` or `No`. Any other value is illegible: that audit does not run and the summary carries a warning. If the review report is missing, or none of the three recommendations is legible, the command reports the gap and ends without judging or fixing anything.

The command then runs the **Assessment pass** over `review.md` and the reports of the audits that finished. It judges each fixable finding that carries no mark, and either leaves it to fix or appends ` (EXCLUDED: <reason>)` to its heading, with a concrete one-line reason. Under `auto` or `ask` the expert makes this judgment; under `no` the coordinator does. Impact, cost, and risk of the correction are things it may weigh; no severity cutoff applies. Questions stay open for you, and no mark is written on them. Each report that received a mark is committed as a temporary commit. The pass requires `proposal.md`, `tasks.md`, and either at least one file under `specs/` or `.openspec.yaml` with `skip_specs: true`. Otherwise the command skips the Assessment pass and the fix, and prints `Cannot start /sai-build for {name}: missing {items}.` after the summary. When every fixable finding is excluded, or none exists, no fix runs.

Otherwise it runs the implement segment on the findings left to fix: RED → GREEN per step, one temporary commit per step, a ` (FIXED)` mark on each resolved finding, and, at the end, the plan tests and the tests related to the whole change, checked against the change base.

Under `auto` or `ask`, the expert then reviews the build of that segment in the expert stage: it changes the code, the build worker answers each change, and each round is bounded to three. Under `ask`, a disagreement left after the last round is put to you once. The stage ends with one temporary commit. A failed or missing expert report stops the run with no final commit, and the temporary commits stay for a resume; the command never falls back to its own Assessment in that case.

Then the command creates the decision records of the run and runs the final verification of the build. If the verification fails after three expert rounds, the run stops with no final commit.

The summary lists the expert's exclusions and changes with their reasons, the finding counts, each audit's status, what was fixed, what was excluded with its reason, what the fix segment left open, and the Questions that stay open. To apply an excluded finding, remove its ` (EXCLUDED: …)` mark from the report and run `/sai-build {name}`. The command ends with `Deep review done.`.

The run makes temporary commits: `review.md` once, each verified audit report once, each report the Assessment pass marked once, the fix steps, and the expert stage. At the end, one final commit squashes every commit of the run from the commit where it started, and carries the reports, the inherent-risk ratings block of `review.md`, and the decision records. A report the project ignores stays on disk uncommitted and is not part of the final commit. The run never pushes.

A rerun of an interrupted run (one that stopped before its final commit) keeps the recorded answer and squash base; a run after a completed one reviews from scratch. A `review.md` whose three recommendations are legible is not regenerated, and an activated audit that already has its report keeps it. The Assessment pass judges only the findings that carry no mark, so the marks of the earlier run stay as its verdicts. To review from scratch, delete `review.md`. The fix segment then resumes through the implement segment's own resume. See [review scope, reports, and fix selection](../review-triage.md) for the complete workflow.

# Review segment coordinator

Fetch `@sai/policies/obstacle-escalation.md`

This card is the review segment of `/sai-deep-review`, which hands it the resolved change `{name}` and the review's scope options. Review that scope (a diff against the parent branch, or the whole tree or a directory with `--full` or `--path`) in a fresh worker and leave the result in `openspec/changes/{name}/review.md`. The segment is done when `review.md` is written, verified, and committed (or left on disk when the project ignores it), or when the diff is empty and the worker says so. It fixes no finding, and it asks the user nothing; the only question it can ask is the escalation of a report the worker cannot produce.

## Step machine

Drive the segment's step machine per `stage-machine-steps.md`: its `sai-state` session key is `review-{name}` and its machine is `review-steps@1`. Its static order is `establish-diff-scope`, `resolve-review-analysis`, `close-review-outcome`, each at `sai/commands/review/steps/{step}.md`; the first progress report carries `review-intake` and `establish-diff-scope`.

## The worker

Fetch `@sai/orchestration/workers/bindings/review-worker.md` and use it.

Create `sai-4-review-worker` once for the run, with the role `review`, and dispose each explorer you dispatched when the segment ends. Its creation message carries the first pointer line, then names the change, the scope options given (`--full`, `--path <dir>`, and `--parent-branch <branch>`, each only when given), and the path `openspec/changes/{name}/review.md`.

Receive with `--command review`. A `completed` report with `outcome: no-changes` is the empty diff. A `needs_input` or `cancelled` report is an obstacle of the segment, because the review asks nothing and is never told to abandon.

## Close

- `completed` with `outcome: no-changes`: write no `review.md` and commit nothing. `/sai-deep-review` decides on that field, never on the summary text.
- `failed`: print the worker's `summary` and end the segment with no closing line. Nothing is committed.
- `completed` without `outcome`: verify the report, then commit it.

**Verify.** Resolve `sai/tools/lint.js` per `tool-resolution.md` and run `node <lint-path> review-report openspec/changes/{name}/review.md --json --cwd <project root>`. It must exit 0, and the worker's `counts` must equal the tool's `counts`. A report that fails is an obstacle of the segment (identifier `review-report`), and the tool output names each defect and where it is.

**Commit.** Make the temporary commit `review` of `/sai-deep-review` § Commits with `openspec/changes/{name}/review.md` as its only path.

A new review regenerates `review.md` completely: earlier findings, their ` (FIXED)` marks, and the user's deletions are replaced, and no earlier report is read.

## Obstacles

This section covers the review worker and each audit worker of the run. Obstacles, the budget of 3 attempts, force majeure, and escalation follow `obstacle-escalation.md`. The obstacles are the worker's report: a report that does not validate, an unreadable or invalid report file (the Verify check fails), a worker that stays silent past what its task needs, and a worker that drifts from its instruction. The goal is a valid report, so respond and keep moving.

The approaches are:

- a corrected instruction to the same worker that names the defect and where it is, which includes asking again when the worker is silent or drifted;
- a new worker, created the same way as the first, with a hand-over note you write that names the symptom; it starts from the first step;
- a mechanical repair you write yourself when the defect is only mechanical, such as a `Summary:` tally that miscounts the findings. A repair never adds, removes, or rewrites a finding.

When escalating, say that nothing is committed. A `stop`, or a question dismissed without an answer, ends the segment with the report so far and no closing line. A report the worker never produced leaves no report file and no commit. `close` the `sai-state` session when the segment ends, in every outcome.

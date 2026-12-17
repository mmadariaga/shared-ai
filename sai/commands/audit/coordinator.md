# Audit segment coordinator (security, performance, and accessibility)

This card is the audit segment of `/sai-deep-review`, which hands it the resolved change `{name}`, each activated audit (`security`, `performance`, or `accessibility`) with its options (the accessibility `--url` included when one was collected), and the report `{report}`, `openspec/changes/{name}/{audit}.md`. Run one cycle per audit: each audits the change in a fresh worker and leaves its result in `{report}`. A cycle is done when `{report}` is written, verified, and committed (or left on disk when the project ignores it), or when the cycle is recorded `failed`. A scope the audit does not apply to still ends this way: the report is the Not Applicable form with its justification. The segment fixes no finding.

## Parallel cycles

Each cycle drives its own step machine per `stage-machine-steps.md`: its own `sai-state` session (key `{audit}-{name}`) and its own machine `{audit}-steps@1`, whose static order is the step ids the audit's worker card lists, each at `sai/commands/{audit}/steps/{step}.md`; a progress report that carries several ids advances the machine past all of them. Fetch the binding of each activated audit, `@sai/orchestration/workers/bindings/{audit}-worker.md`, and use it. Create every activated worker in one same-turn batch, each with the role `{audit}` and its creation message: the first pointer line, then the change, the options of the audit exactly as handed over, and the path `{report}`. The audit workers run in parallel; you do not. Receive each report with the `--command` of its own audit, and issue every `sai-state` call and every commit one at a time, in the fixed order security, performance, accessibility, among the reports that are ready.

**Questions.** A `needs_input` report is answered by you when the change, its artifacts, or the repository answer its `question`: send the answer to the same worker and keep it as an assumption for the Close. When nothing answers it and the answer would change the report, put it to the user through the native picker, with the worker's `options` or options you write that each name a different way forward. Only that audit's cycle waits for the answer: keep driving the other cycles meanwhile. When several questions are pending, ask them one at a time in the fixed order. Under `--unattended` no question reaches the user: answer every such question with your best reading and keep it as an assumption. A question whose answer would not change the report is answered with your best reading and kept as an assumption. A `cancelled` report is an obstacle of the cycle, because the audit is never told to abandon.

## Close

- `failed`: dispose the worker, record the audit `failed` with its `summary`, and commit nothing for it.
- `completed`: dispose the worker, because this result is its last use; then verify the report, then commit it.

**Verify.** The report must be valid on four counts: it exists and is non-empty; the deterministic `audit-report` check passes; its cited paths exist; and the worker's `counts` agree with the `Summary:` tally of the report (a Not Applicable report has no tally and its `counts` are all zero). From the project root, resolve `lint.js` and `check-cited-paths.js` per `tool-resolution.md` and run `node <lint-path> audit-report {report} --audit {audit}` and `node <cited-paths-path> audit-report {name} --audit {audit}`. Both must exit 0. A report that fails is an obstacle of the cycle (identifier `audit-report`), and the tool output names each defect and where it is.

**Commit.** Make the temporary commit `{audit}` of `/sai-deep-review` § Commits with `{report}` as its only path.

`close` each cycle's `sai-state` session when the cycle ends, in every outcome.

A new cycle regenerates the report completely, as the review segment does: an interrupted cycle is not resumed, earlier findings, their ` (FIXED)` marks, and the user's deletions are replaced, and no earlier report is read.

## Obstacles

Follow `sai/commands/review/coordinator.md` § Obstacles, per audit, with these differences:

- A worker already disposed after its `completed` result gets no corrective message: a defect found in its report goes to a new worker or a mechanical repair.
- A worker that returns an accepted `failed` report, or an obstacle whose budget of 3 attempts is exhausted, does not close the run and does not escalate: record that audit as `failed` with its summary or last obstacle, commit nothing for it, and leave any earlier report of that audit as it was. The other audits finish.

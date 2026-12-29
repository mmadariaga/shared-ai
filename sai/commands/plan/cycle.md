# Plan segment cycle

Run Spec and Design within one `/sai-plan` run so both segments share their records and the plan coordinator retains ownership. A segment is done when its checks pass and it emits `segment-done`.

Fetch `@sai/policies/obstacle-escalation.md`
Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, and § The switch; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain.

The producer validates its work. You verify its evidence and own transitions, answers and Git. The hand-off uses the artifacts, accepted report data and verified research references.

## Run state

The `plan-run@1` machine in `sai-state` is your memory outside the conversation. It holds identifiers and paths only: the run directory, the segment now running, the segments completed, the attempts spent per obstacle, the open escalation, and the paths of the files that hold assumptions, reports, findings, and baselines, and the report directory of each worker. Free text never goes into an event, because a shell pipe may re-encode it. It lives in files in the run directory. Write those files with your own write tool; a session that has none, such as `/sai-explore` following `/sai-plan`, writes them through the session shell.

Emit an event as flags, `emit <id> plan-run@1 --set kind=<event> [--set <field>=<id> ...] [--set-path <field>="<path>"]` (for example `--set kind=start --set-path dir="<run-dir>"`), per `@sai/policies/stage-machine.md` § Event delivery, resolving the CLI per `tool-resolution.md`. Every event of this machine holds identifiers and paths only, so none needs an input file. The events are `start`, `segment-start`, `segment-done`, `attempt`, `escalate`, `answer`, `record`, `close`, and `status`. Every response carries `run` (the current state) and `budgets` (the attempts spent per obstacle). When an emit still fails after two retries with a corrected delivery form, keep the same facts in `run-state.md` in the run directory and carry on from there; the run does not stop for it.

**Opening the run.** Plan alone opens and closes `plan-{name}`. Resolve `sai-state` per `tool-resolution.md` and call `plan-open` once with the change name, harness and project root (forms and fields in `sai-state plan-open --help`). The opening returns the first report directory, which is the spec worker's. If the CLI is unavailable or opening fails, report the cause and stop before dispatch. The emitter fallback above starts only after opening succeeds.

## The worker

When the segment needs a worker, create it once with the binding the segment card names and run it through that binding and `subagent-coordinator.md`.

**Warm and dispose.** Spec closes with its segment. Dispose design-lite on verified final delivery, RED at Design close after applicable proof. Use a fresh design worker for each expert contrast.

**Pointers.** Drive the segment's step machine per `stage-machine-steps.md`, but after each accepted report whose `step_ids` is not empty emit its ids from the accepted payload with `emit <id> <machine> --add step_ids=<id>` (one `--add` per id) instead of the progress emit, because `subagent-reports.js receive` already validated the report.

**Reports.** Run each worker per `subagent-coordinator.md`, with `--command spec`, `design`, or `implement` (the plan RED) and the roles `spec`, `design`, and `plan RED`, and emit `record` (`report`) for each accepted report. The spec worker uses the directory `plan-open` returned, routed by the `route` call of `subagent-coordinator.md` § Directory and expected file. Every other worker, a replacement included, gets its own, opened with `node <transfer-path> open --note "open the <role> report directory" --harness <claude|opencode> --agent <worker name> --cwd <project-root> --like <the first report directory>` and recorded with `emit <id> plan-run@1 --set kind=record --set ref=report-dir --set-path path="<dir>"`. `completed` closes the message's work, `failed` and `cancelled` are obstacles, and `needs_input` is a question.

**Questions.** A report with `status: needs_input` carries a question the worker could not settle. You answer it, because the run has no human in the loop:

- When the change document, the run's feedback, the change's artifacts, or the repository answers it, give that answer. Append the question, the answer, and its source to `assumptions.md` in the run directory, emit `record` (`assumption`) the first time the file is written, and continue the worker with the answer alone.
- When none of them answers it and the answer would not change the artifacts, choose the most conservative reading, record it as an assumption with the source `judgment`, and continue the same way.
- When none of them answers it and the answer would change the artifacts, escalate it per Obstacles with the worker's options as the ways to continue, and carry the user's answer to the worker.

Assumptions are never written into the change or the repository.

## Research hand-over

Research the spec worker already did reaches the design segment of the same run as pointers to the explorers' original reports, never as a rewrite.

- **Research directory.** Use `research_dir` when opening returned one. It outlives the spec worker's report directory so design can read it, and the run closes it. Without it, omit the directory from the spec brief and carry `research_warning` to close.
- **Spec segment.** The spec task message names `research_dir: <path>` in its brief. After each accepted `completed` spec report, write that report's `research_files`, copied from the accepted payload, to `research-files.json` in the run directory, replacing the earlier file, so a resumed run reads it there.
- **Before the design brief.** Check each reference of `research-files.json` with `node <transfer-path> verify --note "check a research reference" --dir <research directory> --path <path> --sha256 <sha256>` (resolved per `tool-resolution.md`), in one same-turn batch. The valid references go into the design brief as the pointers `<path> <sha256>`, one per line. When the file does not exist, the list is empty and there is nothing to check or to warn about. When any reference fails (the file is missing, its hash differs, or the research directory is gone), leave it out and keep one line for the closing report: `Research hand-over: {n} of {m} saved research files were unusable, so design researched what they covered.` A failed reference never stops the run and spends no attempt.

**Spec brief template.** After the report envelope, fill the pointer from `spec-steps@1` and omit absent optional fields.

```
Active step: {stage} — follow {next.follow}
Change name: {change-name}
document_file: {verified document path}
feedback_file: {feedback path}
research_dir: {plan-open research_dir}
Run directory: {plan run directory}
Protected paths: {§ Commit, one per line}
```

## Mechanical checks

Fetch? `@sai/commands/plan/validation.md` when preparing or accepting proof. No-change completion still requires applicable checks. A failed segment check is obstacle `checks` unless the segment names another identifier: send the failure to its producer as a fix attempt, never as a review finding.

## Review

A segment runs no review round of its own. The expert agent pass over the whole plan (specifications, design, and plan tests together) runs once, after both segments, in the plan stage of `/sai-plan` (`sai/commands/plan/coordinator.md` § Plan stage). The segment card's review criteria are the criteria that review applies to its artifacts. Its artifacts are checked mechanically, and an open finding of the expert agent is never a segment obstacle. Scope observations are reported as `artifact-review-contract.md` § Scope observations gives them.

## Commit

Segments make no commits. Before the first dispatch, call `plan-git.js baseline` (see `--help`) and record its baseline path. Name protected paths in the briefs. The candidate set is `proposal.md`, `.openspec.yaml`, `specs/`, `design.md` and `tasks.md` under this change, `docs/glossary/` and `GLOSSARY.md` (deletion included) if Spec wrote them, eligible stubs, fixtures, helpers and tests from accepted plan RED reports, and new expert tests approved against the plan. Use this same set for scope and commits.

Invoking the command authorizes these local commits and the one telemetry commit of `change-telemetry.md`, and nothing else: never push, and never commit any other path outside the plan list. The one addition is the root `SAI_LEARNINGS.md` with its pending change, which the final `finalize` adds itself.

## Obstacles

Obstacles, the budget of 3 attempts, force majeure, and escalation follow `@sai/policies/obstacle-escalation.md`.

Name each obstacle `checks`, `worker`, `report-{k}`, or the segment card's own; a report that does not validate is an obstacle `report-{k}`, handled as `subagent-coordinator.md` § Invalid reports and hung workers says. A mechanical repair covers defects such as a delta header, a cited path with a single obvious candidate, or a heading. A new worker receives a hand-over file you write in `handover-{segment}-{k}.md` in the run directory (the segment's goal, the files already written, the steps already reported, and the symptom). The files in the working tree stay as they are. The new worker starts at the first step the artifacts on disk do not yet satisfy.

Force majeure here, besides what the policy names: an unanswerable question that would change the artifacts, and foreign work in a path the segment must commit. Save the pending question and options in `escalation.md` in the run directory before emitting `escalate` for the obstacle, so either kind of resumption can ask it again.

## Resuming

- **A context compaction inside this invocation** continues pending work. Emit `status`, read the referenced files, and reconcile them with the artifacts and `git log`. Continue the first pending Start, segment, or plan-stage step without replaying accepted work or side effects. If the worker handle is lost, create a replacement with its hand-over without spending an attempt. Reuse the active worker's recorded report directory; if gone, use `subagent-reports.js open --plan-run-dir <run directory>` for the active harness and record the new `report-dir`, without reopening the run.
- **Pending escalation.** When the recovered or compacted run is `escalated`, ask the pending question from `escalation.md` before continuing. Use Obstacles for the answer and carry it into the pending work.

## Closing a segment

Give brief progress, return the outcome and accepted evidence to Plan, and emit `segment-done` after the checks pass.

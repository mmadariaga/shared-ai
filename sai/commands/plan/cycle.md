# Plan segment cycle

Run Spec and Design within one `/sai-plan` run so both segments share their records and the plan coordinator retains ownership. A segment is done when its checks pass and it emits `segment-done`; the plan coordinator closes the run.

Fetch `@sai/policies/obstacle-escalation.md`
Resolve `sai/policies/cache-warming.md` with the fetch tool in path mode. Read the opening Terms paragraph, § Begin, § The switch, § Warming diagnostic, § Dispose, and the **Wake acknowledgement** paragraph of § Arm, wake, and window; read § Arm, wake, and window and § Retire at terminal output too only when `begin` returns a chain.
Fetch `@sai/policies/worker-report-receiver.md` for every spec, design, and plan RED report, using the report directory returned by Opening the run.

The producer validates its work. You verify its evidence and own transitions, answers and Git. The hand-off uses the artifacts, accepted report data and verified research references.

## Run state

The `plan-run@1` machine in `sai-state` is your memory outside the conversation. It holds identifiers and paths only: the run directory, the segment now running, the segments completed, the attempts spent per obstacle, the open escalation, and the paths of the files that hold assumptions, reports, findings, and baselines, and the report directory of the run. Free text never goes into an event, because a shell pipe may re-encode it. It lives in files in the run directory, which is why a worker returns the path of its report and not the report. Write those files with your own write tool; a session that has none, such as `/sai-explore` following `/sai-plan`, writes them through the session shell.

Emit an event as flags, `emit <id> plan-run@1 --set kind=<event> [--set <field>=<id> ...] [--set-path <field>="<path>"]` (for example `--set kind=start --set-path dir="<run-dir>"`), per `@sai/policies/stage-machine.md` § Event delivery, resolving the CLI per `tool-resolution.md`. Every event of this machine holds identifiers and paths only, so none needs an input file. The events are `start`, `segment-start`, `segment-done`, `attempt`, `escalate`, `answer`, `record`, `close`, and `status`. Every response carries `run` (the current state) and `budgets` (the attempts spent per obstacle). When an emit still fails after two retries with a corrected delivery form, keep the same facts in `run-state.md` in the run directory and carry on from there; the run does not stop for it.

**Opening the run.** Plan alone opens and closes `plan-{name}`; run one Plan invocation per change at a time because its session has one writer. Resolve `sai-state` per `tool-resolution.md` and call `plan-open` once with the change name, harness and project root (forms and fields in `sai-state plan-open --help`). Use the returned session id, run state and directories. `fresh` starts a run; `recovered` keeps the interrupted run and enters Spec again once any pending escalation is resolved. If the CLI is unavailable or opening fails, report the cause and stop before dispatch. The emitter fallback above starts only after opening succeeds.

## The worker

When the segment needs a worker, resolve `sai/commands/plan/worker-common.md` with the fetch tool in path mode and read only § Messages for the brief fields. Create the segment's worker once with the binding the segment card names. The creation dispatch carries only the ready prompt; the worker returns `event: ready`, and the task goes to the same worker in the next message. A worker that returns no ready is an obstacle. Continue it with the harness call its binding names: `SendMessage` to the captured agent ID on Claude Code, `subagent` with the same `agent` and the captured `sessionID` on opencode. On Claude Code the timing of each continuation is that of `@sai/policies/worker-lifecycle.md` § Continuation timing; on opencode, send it after the worker's completion notification has arrived.

**Warm and dispose.** Use the `cache-warming.md` switch and `worker-lifecycle.md` stop calls. Spec closes at its segment boundary. On successful Design close, dispose plan RED if created, and Design too under `no`, after final proof. Otherwise retain Design through expert feedback and any related verification corrections, then dispose it. Keep a worker waiting for an escalated `needs_input` until its answer; dispose on replacement, dismissal or stop. Helpers and explorers follow `worker-lifecycle.md`.

**Pointers.** The segment's `reset` response names its first filed step. The task message opens with `Active step: <stage> — follow <next.follow>`, then the brief. After each accepted report whose `step_ids` is not empty, emit the step ids to the machine, copied from its payload, through `emit <id> <machine> --add step_ids=<id>` with one `--add` per id, and send `Active step: <stage> — follow <next.follow>` from the response, until the machine reports `done`. A message without a pointer leaves the active step unchanged. If an emit or reset fails, use the segment card's static order.

**Reports.** The first task message to a worker, a replacement included, opens with the line `--report-dir <report directory>`; every later message to that worker leaves it out. Each message names an unused `{segment}-{k}.yaml`, including on recovery. The worker saves it and returns only `{path, sha256}` and its `warming` line. For every response after ready, run `node <transfer-path> receive --note "receive the plan worker report" --kind terminal --command <spec|design>` on its reference (resolved per `tool-resolution.md`; the plan RED of the design segment is received with `--command implement`) before you read any field. Use the accepted `validation.payload` and emit `record` (`report`); if transfer cannot be resolved, stop: you never interpret a report by reading it. Inline results are invalid. `completed` closes the message's work, `failed` and `cancelled` are obstacles, and `needs_input` is a question.

**Undelivered reports.** While you wait for the worker's result, follow `worker-report-receiver.md` § Undelivered reports: watch the report directory and receive each reference with `receive`. The worker writes the segment's artifacts, so its writable paths are `openspec/changes/{name}/` and, in the spec segment, `GLOSSARY.md`, plus its scratch folder `scratch-{segment}` in the run directory (only a path: name it in the brief, and the worker creates it) and, in the spec segment of a run that holds a research directory, that directory, so a write of one of its explorers counts as activity of the worker. Write them once as the JSON array of the watch's `--input-file` in the run directory, and reuse that file for every relaunch of the watch and for a replacement worker.

**Questions.** A report with `status: needs_input` carries a question the worker could not settle. You answer it, because the run has no human in the loop:

- When the change document, the run's feedback, the change's artifacts, or the repository answers it, give that answer. Append the question, the answer, and its source to `assumptions.md` in the run directory, emit `record` (`assumption`) the first time the file is written, and continue the worker with the answer alone.
- When none of them answers it and the answer would not change the artifacts, choose the most conservative reading, record it as an assumption with the source `judgment`, and continue the same way.
- When none of them answers it and the answer would change the artifacts, the question is force majeure: escalate it at once (see Obstacles) with the worker's options as the ways to continue, and carry the user's answer to the worker.

Assumptions are never written into the change or the repository. The closing report lists them.

## Research hand-over

Research the spec worker already did reaches the design segment of the same run as pointers to the explorers' original reports, never as a rewrite.

- **Research directory.** Use `research_dir` when opening returned one. It is separate because the report watch treats unledgered files as undelivered reports. Without it, omit the directory from the spec brief and carry `research_warning` to close.
- **Spec segment.** The spec task message names `research_dir: <path>` in its brief, and the watch's writable-paths file lists that path. The spec worker passes the path to its explorers, saves its annotations there, and lists every reference in `research_files` of its `completed` reports (`sai/commands/spec/worker.md` § Research hand-over). After each accepted `completed` spec report, write that report's `research_files`, copied from the accepted payload, to `research-files.json` in the run directory, replacing the earlier file, so a resumed run reads it there. It holds pointers only, and nothing summarizes or rewrites an explorer report on the way.
- **Before the design brief.** Check each reference of `research-files.json` with `node <transfer-path> verify --note "check a research reference" --dir <research directory> --path <path> --sha256 <sha256>` (resolved per `tool-resolution.md`), in one same-turn batch. The valid references go into the design brief as the pointers `<path> <sha256>`, one per line. When the file does not exist, the list is empty and there is nothing to check or to warn about. When any reference fails (the file is missing, its hash differs, or the research directory is gone), leave it out and keep one line for the closing report: `Research hand-over: {n} of {m} saved research files were unusable, so design researched what they covered.` A failed reference never stops the run and spends no attempt.

## Mechanical checks

Fetch? `@sai/commands/plan/validation.md` when preparing or accepting proof. No-change completion still requires applicable checks. A failed segment check is obstacle `checks` unless the segment names another identifier: send the failure to its producer as a fix attempt, never as a review finding. A failed integrated final check under `no` stops immediately.

## Review

A segment runs no review round of its own. The expert agent pass over the whole plan (specifications, design, and plan tests together) runs once, after both segments, in the plan stage of `/sai-plan` (`sai/commands/plan/coordinator.md` § Plan stage). The segment card's review criteria are the criteria that review applies to its artifacts. Its artifacts are checked mechanically, and an open finding of the expert agent is never a segment obstacle. Scope observations are reported as `artifact-review-contract.md` § Scope observations gives them.

## Commit

Segments make no commits. Before the first dispatch, call `plan-git.js baseline` (see `--help`) and record its baseline path. Keep it across recovery. Name protected paths in the briefs; escalate foreign work in a needed path per Obstacles. The candidate set is `proposal.md`, `.openspec.yaml`, `specs/`, `design.md`, `tasks.md` under this change, `GLOSSARY.md` only if Spec wrote it, eligible stubs, fixtures, helpers and tests from accepted plan RED reports, and new expert tests approved against the plan. Use this same set for scope and commits.

Invoking the command authorizes these local commits and nothing else: never push, and never commit a path outside the plan list.

## Obstacles

Obstacles, the budget of 3 attempts, force majeure, and escalation follow `@sai/policies/obstacle-escalation.md`. An obstacle is anything that prevents closing the segment: a failing mechanical check, a worker whose report does not validate or cannot be read, a worker that stays silent past what the step needs, a worker that drifts from its instruction, or a failing tool. The goal is to close the segment, so respond and keep moving.

Name each obstacle `checks`, `worker`, `report-{k}`, or the segment card's own. A report that does not validate is an obstacle `report-{k}`. The approaches are:

- a corrected instruction, which includes asking the same worker again when its report is invalid, it is silent, or it drifted; the first invalid report goes back to the same worker with the validator's errors, and a second consecutive invalid report from that worker replaces it (`worker-report-receiver.md` § Invalid reports);
- a mechanical repair you write yourself when the defect is only mechanical, such as a delta header, a cited path with a single obvious candidate, or a heading. A repair never adds, removes, or rewrites content;
- a new worker, created when asking the same worker again did not help. It receives a hand-over file you write in `handover-{segment}-{k}.md` in the run directory (the segment's goal, the files already written, the steps already reported, and the symptom). The files in the working tree stay as they are. The new worker starts at the first step the artifacts on disk do not yet satisfy. Its first task message opens with the same `--report-dir` line the run recorded.

Before each attempt, emit `attempt` for the obstacle. Force majeure here, besides what the policy names: an unanswerable question that would change the artifacts, and foreign work in a path the segment must commit. Save the pending question and options in `escalation.md` in the run directory before emitting `escalate` for the obstacle, so either kind of resumption can ask it again. Say what is done and committed. Emit `answer` for the obstacle with the user's choice (`continue` or `stop`). A `stop` closes the run.

## Resuming

- **A context compaction inside this invocation** continues pending work. Emit `status`, read the referenced files, and reconcile them with the artifacts and `git log`. Continue the first pending Start, segment, or plan-stage step without replaying accepted work or side effects. If the worker handle is lost, use the ready handshake and hand-over of a replacement without spending an attempt. Reuse the last available report directory; if gone, use `transfer.js open --plan-run-dir <run directory>` for the active harness and record the new `report-dir`, without reopening the run.
- **Pending escalation.** When the recovered or compacted run is `escalated`, ask the pending question from `escalation.md` before continuing. Use Obstacles for the answer and carry it into the pending work; an unanswered question leaves it pending.

## Closing a segment

Give brief progress; return the outcome and accepted evidence to Plan. After checks pass, dispose workers at their last use and emit `segment-done`. Plan alone closes the run.

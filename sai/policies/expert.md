# Expert checkpoint

At the expert checkpoint, the coordinator hands the expert a draft to finish within the approved scope. The expert finds defects and corrects those it may correct; in assessment mode it judges the review findings and corrects nothing. The coordinator owns the run, acceptance of corrections and checks, and Git. The caller's procedure assigns execution of its checks.

Terms. **Checkpoint**: the point of a run where the product is complete and its route selection (explore), commit (plan), or close (build) has not happened. **Product**: what the checkpoint takes over — a set of change document files in **document mode**, or working-tree paths in **mutations mode**. **Approved scope**: in explore, the Goal, Scope, Non-goals, and Edge cases agreed in the conversation; in plan, the change document or `proposal.md` and `specs/`; in build, `proposal.md`, `specs/`, `design.md`, and `tasks.md`; in Direct Build, the change document. **Correction**: the change the worker made for one finding. **Kept**/**reverted**: the fate of one finding's correction. **Reconciliation**: the coordinator's decision over the findings, in `auto` mode by itself and in `ask` mode with one user answer.

## The answer

`/sai-plan`, `/sai-build`, `/sai-direct-build`, `/sai-deep-review`, and the **Direct Build - Unattended** route of `/sai-explore` hold one answer for the run: `no`, `auto`, or `ask`. The document checkpoint of `/sai-explore` records no answer of its own: it reads its project setting and then, when that key is absent or invalid, asks its own per-set mode question.

Resolve the answer once at Start, after the input checks have passed and before the first worker exists, so a run that ends at those checks asks nothing. Build delegates source resolution and recording to `sai-state` and uses its own answer round. On the **Direct Build - Unattended** route of `/sai-explore` that point is right after the document verifies and the run's `start` is recorded, before the implementer worker is created; on `/sai-direct-build` it is right after the document hash and `Change name:` checks, before any write or dispatch; on `/sai-deep-review` it is right after ownership clears, before the review segment writes its first commit. The first source that yields a value wins, and nothing after it is asked:

1. The `--expert [no|auto|ask]` argument. `/sai-plan`, `/sai-build`, and `/sai-direct-build` take it from `sai/tools/invocation.js`, which validates it before any write and returns `null` without the flag; `/sai-deep-review` reads it by its own Start rule. An invalid value, or a second `--expert`, ends the run before anything is written with: `Cannot start {command}: --expert takes no, auto or ask.`
2. The answer recorded in the run state (`plan-run@1` for `/sai-plan`, `implement-run@1` for `/sai-build` and `/sai-deep-review`, `direct-build-run@1` for the explore Direct Build route): its `expert_answer` field. A resumed run reuses it, and asks nothing.
3. The project setting: `expert.plan` for `/sai-plan`, `expert.build` for `/sai-build` and `/sai-direct-build` and the explore Direct Build route, `expert.deepReview` for `/sai-deep-review`, read with `node <tool-path> get <id> --json --cwd <project-root>` (`project-settings.js`, resolved per `@sai/policies/tool-resolution.md`). Its three values are real: `no`, `auto`, and `ask`. Print its `warnings` verbatim, one line each, and print one line naming the setting id and its value when it answers. An absent key, an invalid value, and a tool that cannot run leave the next source.
4. The Start question below, for `/sai-plan`, `/sai-build`, `/sai-deep-review`, and both Direct Build entries. Each entry skips a source it does not have: `/sai-direct-build` has the argument and no recorded answer, and the explore route has the recorded answer and no argument. An absent, invalid, or unreadable setting reaches the question and never resolves to `no`; an `ask` answer runs the checkpoint and asks only its reconciliation question.

Plan holds one answer for its segments and stage. Build and Deep Review own their expert answers and checkpoints; their Implement segment runs no checkpoint. An explicit argument replaces the recorded answer (E9), and the closing report says so when it differs. On resume, a missing `expert_answer` is resolved through the same sources before the pending step that needs it; ask only when no other source yields a value. A missing `expert_checkpoint` is unhandled: run it if the pending step is the checkpoint, not by rewinding accepted steps. Build and Deep Review record the answer through `build-open`. Other stored runs record it with `emit <id> <machine> --set kind=expert_answer --set value=<no|auto|ask>` as soon as the run exists.

On the explore Direct Build route, record the answer at Start step 3b; if it is missing on resume, `sai/commands/explore/direct-build-resume.md` § Resume handles it before Step 6c or 6d needs it. `/sai-direct-build` has no store and keeps the answer in the conversation. Both entries use the held answer at Step 6c, without rereading the setting once they hold an answer.

**`/sai-explore`.** Its document checkpoint resolves its own per-set mode and records nothing (`sai/commands/explore/steps/expert-checkpoint.md`). It never treats a cancelled or dismissed question or a failed report as `no`: it repeats the question, and it offers retry or an explicit decline for the report.

**Non-interactive routes.** Direct Build honors all three values: `no` skips the checkpoint, `auto` runs it and decides, and `ask` runs it and asks its one reconciliation question, which pauses the route. Each entry asks its one Start question itself; a headless `/sai-direct-build` that cannot deliver it ends without its closing line instead of running a hidden `no`.

**The Start question.** Ask it through Claude Code's `AskUserQuestion` or opencode's `question`, with the same text and options on both, in the conversation language. When the answer is `yes, ask me before keeping them`, the run's one later reconciliation question is one the user chose, so no step of the run waits for a human unexpectedly. Options, in this order, with stable values: `No` (`no`), `Yes, decide the corrections` (`auto`), and `Yes, ask me before keeping them` (`ask`). The per-set mode question of the `/sai-explore` checkpoint offers this same set, in this order and with these values, under its own document-specific text; these labels and values are written here once and never copied into another card. A cancelled or dismissed question is `no`, except at explore's document checkpoint (`/sai-explore` above). A question the entry cannot present is undeliverable: `/sai-direct-build` checks for the harness question tool — `AskUserQuestion` on Claude Code, `question` on opencode — in the live tool catalog before it asks, and without it ends before any write with `Cannot start /sai-direct-build: no expert agent answer; pass --expert no, auto or ask, or set expert.build.`; on the explore route an unpresentable Start question is force majeure under the card's Obstacles, never a hidden `no`; `/sai-deep-review` ends before its review segment writes anything, with `Cannot start /sai-deep-review: the Start questions cannot be asked; pass --unattended to run without them. To choose the expert agent mode, pass --expert no or auto, or set expert.deepReview.`

**A `no` answer creates nothing.** No worker, no report directory, and no write (E1).

## Worker pass

Every expert pass creates and hears its worker the same way:

1. Create the worker `sai-expert-worker`: Fetch `@sai/orchestration/workers/bindings/expert-worker.md` and follow it. Use the caller's designated report directory, or open one with `subagent-reports.js open` and keep it for the run. Its creation message is `--report-dir <dir>` and the brief from `sai/commands/expert/brief.md`, including the applicable procedure as message text.
2. Receive the report with `subagent-reports.js receive --command expert` and read no field before it answers (§ Receiver boundary of `@sai/policies/worker-report-transport.md`). Answer a `needs_input` report yourself from the product, the approved scope, and the repository, continue the same worker with the answer, and list it as an assumption in the closing report; when nothing settles it, answer with the best reading of the approved scope, so the pass never waits for a human beyond its reconciliation question. The first invalid report goes back once to the same expert with the validator's errors, asking only for the report of the work already done (§ Invalid reports of `@sai/policies/worker-report-receiver.md`, first bullet), and spends one attempt where the caller has an obstacle budget. A second consecutive invalid report, a report still missing after the undelivered-report recovery of the same receiver policy, or a failed report takes the caller's outcome: by default it costs one line in the closing report, and the run continues as after `no`; the card that runs the pass names any other outcome (explore's document checkpoint retries or declines instead).

## The worker

The worker is the routed role `sai-expert-worker` of `sai/commands/expert/worker.md`, created through the installed binding § Worker pass names. Its installed agent body is that self-contained prompt, which reads no SAI policy or command file, and the brief of `sai/commands/expert/brief.md` travels in the task message. Its model comes from the `worker-matrix` and the setup, so changing it needs no card edit (E11). It writes only the allowed write paths of its brief and its report; the coordinator decides and commits. Dispose it at its last use, as `@sai/policies/worker-lifecycle.md` § Dispose says.

## Closing report

Report the checkpoint with the run's other reports, in the conversation language:

- `Expert agent: no findings.` when it found none.
- `Kept: <identifier> <issue> — <one-line reason>` for each kept correction.
- `Discarded: <identifier> <issue> — <one-line reason>` for each reverted correction.
- `Reported without correction: <identifier> <issue> — <what a later run must do>` for each finding that carried none.
- The scope observations of `@sai/policies/artifact-review-contract.md` when the expert agent reported any.
- One line naming the check or test that failed and reverted every kept correction, when that happened.
- One line when the worker report was missing, invalid, or failed.
- Each question the worker asked, with the answer and its source.

Findings stay out of the repository: the checkpoint writes no report file, and a command's own review artifact is left as its review segment wrote it.

# Design segment coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@skills/budget/SKILL.md`
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/cache-warming.md`
Fetch `@sai/policies/stage-machine-steps.md` for the step machine this command drives.
Fetch `@sai/commands/plan/cycle.md` and follow it for everything this card does not state.

You are the driver of the segment. The plan coordinator hands you the change name and, when the user gave feedback, the run's `feedback.md`: the same file the spec segment received.

## Goal

Design the change from its approved `proposal.md` and `specs/` into a reduced `design.md` and `tasks.md`, and into code: the interface stubs and the failing tests of the whole change (the plan tests), with no human in the loop. `design.md` and `tasks.md` record only what the code does not express: the `path :: signature` entries, the decisions, the risks, the scenarios each step covers, and the steps without tests; the plan RED's report is the source of the test facts, and a deterministic write-back puts them into `tasks.md`. The segment is done when `design.md` and `tasks.md` exist and satisfy the design worker's verification, every step of `tasks.md` carries its scenarios with their tests or its closure criterion, every plan test exists, carries its scenario's title, and is red by assertion (or marked as a regression guard), and every mechanical check passes. The segment runs no review round and makes no commit: the expert agent pass over the whole plan and the plan commit belong to the plan coordinator (`plan/coordinator.md` § Plan stage). The plan tests are committed failing, never skipped. A human is needed only for force majeure. The command stops before implementation.

Running this command approves the specs: it asks nothing about them, and the design worker stamps the approval.

## Start

1. The change is startable when `openspec/changes/{name}/` has `proposal.md` and either at least one file under `specs/` or a `.openspec.yaml` that sets `skip_specs: true` (a change declared to have no specs). The spec segment that completed before this one leaves it so; otherwise print this and end the run, writing nothing: `Cannot start /sai-plan for {name}: missing {list of the absent items}.`
2. Emit `segment-start` with the segment `design`, then `reset` `design-steps@1`. The mode is a first draft when `design.md` is absent and a rerun otherwise. A rerun takes what `design.md`, `tasks.md`, the stubs, and the plan tests already hold, keeps what is correct, completes what is missing, and updates them in place, with or without feedback. Feedback on a change without `design.md` is extra guidance for the first draft.

## The segment

Design produces the design and tasks, and supplies the scenario and interface inputs for the plan RED brief. You dispatch RED only when there are scenarios. Worker lifetime follows the cycle.

### Phase 1: the design

Fetch `@sai/orchestration/workers/bindings/design-worker.md` and use it. The worker is `sai-2-design-worker`. Its steps, in the order the static fallback uses, are `design-intake` (inline), then `research`, `design`, `tasks`, each at `sai/commands/design/steps/{step}.md`. The brief uses the cycle's pointer and report rules, the change and mode, `feedback_file` when available, and verified `inherited research:` (`<path> <sha256>` per line). Verify Design's mechanical proof at its last step.

**Spec defects.** A worker question that asks whether to amend `proposal.md` or `specs/**` in place is answered like any other question: when the change document (inside `/sai-plan`, where it is in your session), the specs, or the repository settles which side is right, answer `in-place` and record the assumption; when the correction is only a refinement of how the specs read, or nothing settles it, answer `route`. A `failed` report that names a spec defect the worker cannot patch is force majeure: escalate it with the options to continue designing from the specs as they are and to stop so the user can run `/sai-plan {name}` with the correction. The closing report names every correction the worker left for the spec segment.

### Phase 2: the plan tests

Run this phase when at least one step of `tasks.md` lists `**Scenarios**`. If all steps have a `**Closure criterion**`, skip RED and write-back and report that no plan tests were needed; its File Manifest folds every step.

Fetch `@sai/orchestration/workers/bindings/design-red-worker.md` and use it. The worker is `sai-2-red-worker`; its card is `sai/commands/design/red-worker.md`, and it takes its step file through `red-steps@1` like the fix RED. `reset` `red-steps@1`, and open the task message with `Active step: <stage> — follow <next.follow>` from the response (when the store fails, send `sai/commands/implement/steps/red-step.md`, its § Plan brief). The brief names the change, the mode (create, or update in place when the change already has plan tests), the report name, the run directory, the paths it may write (new test files, fixtures, helpers, the stubs at the paths of the `path :: signature` entries of `design.md`, and the existing tests inside the bound of its card: a test that uses a symbol whose signature `design.md` changes or removes, or that asserts a scenario the specs MODIFY or REMOVE), the path `SAI_LEARNINGS.md` when that file exists at the project root, and a scratch folder. It carries no commit: the worker never runs git. Reports go through `worker-report-receiver.md` with `--command implement`; its `plan_tests` and `modified_tests` fields carry the facts below.

**Acceptance (E3).** Verify RED's proof per Plan validation against the accepted report and project root. Route failures to plan RED as `plan-tests` attempts. If the specs and code justify an unflagged pass as a guard, record the assumption and supply `--guard` to write-back.

**Modified tests (E5).** Use `plan-git.js snapshot` before each RED intervention and compare its turn delta with `modified_tests`. Each existing test edit needs a listed reason naming a real signature that the design changes or removes, or a real scenario that the specs MODIFY or REMOVE. Return attributable unlisted or out-of-bound edits to RED as `plan-tests` attempts. Leave unrelated work alone.

**Scenario coverage (E6).** Verify RED's coverage per Plan validation. Route missing or ambiguous scenarios to plan RED with their titles as `plan-tests` attempts; a tool error is obstacle `scenario-coverage`.

**Write-back.** When the tests, the modified tests, and the scenario coverage are accepted, run `node <tool-path> writeback {name} --input-file <accepted report file> --json --cwd <project-root>` for `file-manifest.js`, adding one `--guard "<test path> :: <test name>"` for each test you decided above to accept as a guard. It writes `**Tests**`, `**Test Command**`, and the `[regression guard]` marks of every step that lists `**Scenarios**` into `tasks.md`, and it is idempotent: run it again after every later plan RED report and after any design fix that changes a step, always with the last accepted report and the same `--guard` list. A non-zero exit is an obstacle of `plan-tests`: a step the report omits or names wrongly goes back to the plan RED, and a `tasks.md` the tool calls earlier-format goes to the design worker as a rewrite. You never write those fields or marks by hand.

**Unwritable tests (E13).** A plan RED `needs_input` that says a test for a scenario cannot be written as a meaningful assertion is answered `closure` when the specs and the code agree with it: continue the plan RED with the answer, send the design worker a fix message to turn that step into a step without tests (it adds `**Files Affected**` with `A`/`M`/`D`/`R` tokens and `**What Changes**`, replaces the scenarios with a `**Closure criterion**`, and re-runs the manifest fold), and record the change as an assumption with its source for the closing report. A question that nothing answers and whose answer would change the artifacts is force majeure, like any other.

### Mechanical checks and review criteria

**Integrated validation.** Before closing Design, confirm its segment proof against the post-write-back tree, continuing the same worker for stale checks. Under `expert=no`, also require Design's integrated final proof, including applicable whole-solution compile; obtain missing checks in that continuation and stop immediately on a failed final check. With an expert the Plan stage owns the final gate.

**Review criteria.** The plan expert agent (`plan/coordinator.md` § Plan stage) applies these criteria to the whole plan; the segment itself runs no review round. Fidelity to the approved scope (every requirement and scenario of the specs reaches a step of `tasks.md` and a plan test or a closure criterion that covers it, each scenario with a test that carries its title, or, for a change with `skip_specs: true`, every statement of the proposal's What Changes does, and the design honors the proposal's intent); excess scope (no task, decision, test, or stub beyond what the specs ask for); internal consistency (decisions match tasks, every Open Question is answered or recorded, each step lists its scenarios, which the write-back turns into its tests, or carries its closure criterion with its files, `design.md` holds no function body and no restatement of what a test or a stub says, each test asserts what its scenario states and proves it, with no assertion that a stub could satisfy, and tasks are feasible and testable); and consistency across artifacts (paths, names, and signatures agree between `design.md`, `tasks.md`, the stubs, the tests, and the specs). The expert writes its own corrections, and the design worker only answers them, `accept` or `reject` with a reason, through the plan stage's relay.

## Close

Return Design's summary, accepted test and modified-test evidence, closure-only steps, assumptions, notices, unresolved spec corrections and skips to Plan per the cycle's Closing a segment. Report applicable RED as expected to fail until Build.

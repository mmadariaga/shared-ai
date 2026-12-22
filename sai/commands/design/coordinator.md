# Design segment coordinator

Fetch `@sai/policies/remember.md`
Fetch `@skills/safe-operations/SKILL.md` and use it.
Fetch `@skills/budget/SKILL.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/stage-machine-steps.md` for the step machine this command drives.

You are the driver of the segment. The plan coordinator hands you the change name and, when the user gave feedback, the run's `feedback.md`.

## Goal

Design the change from its approved `proposal.md` and `specs/` into a decisions-only `design.md` with a verified Test Command (design-lite), then into code and `tasks.md`: the plan RED decides the interfaces, writes the stubs and the failing tests of the whole change (the plan tests), and writes `tasks.md`, with no human in the loop. `design.md` records only the approach decisions and risks; no artifact carries a `## Target State`, so stubs and tests are the only source of truth for interfaces. The plan RED's report is the source of the test facts, and a deterministic write-back puts them into `tasks.md`. The segment is done when `design.md` and `tasks.md` exist and satisfy their verification, every tested step of `tasks.md` carries its tests and test command (or every step carries its closure criterion), every plan test exists, carries its scenario's title, and is red by assertion (or marked as a regression guard), and every mechanical check passes. The plan tests are committed failing, never skipped. The command stops before implementation.

## Start

1. Emit `segment-start` with the segment `design`, then `reset` `design-steps@1`. The mode is a first draft when `design.md` is absent and a rerun otherwise. A rerun takes what `design.md`, `tasks.md`, the stubs, and the plan tests already hold, keeps what is correct, completes what is missing, and updates them in place, with or without feedback. Feedback on a change without `design.md` is extra guidance for the first draft. A rerun of a change planned in the earlier format (`## Target State` in `design.md`) is rewritten in the current one.
2. **Out-of-scope fixes.** Append each `out_of_scope_fixes` entry (path, change, reason) of the accepted spec reports to `declared-fixes.md` in the run directory, and do the same after every accepted design and plan RED report. A test or fixture that the spec or design worker changed goes back to it to undo by editing. An error a worker delegates in `notes` goes to the agent that owns the file, in its next brief.

## The segment

Design-lite supplies `design.md` and the verified Test Command; plan RED then decides the interfaces, writes the tests and stubs, and writes `tasks.md`.

### Phase 1: the design (design-lite)

Fetch `@sai/orchestration/workers/bindings/design-worker.md` and use it. The worker is `sai-2-design-worker`. Its steps, in the order the static fallback uses, are `design-intake` (inline), then `research`, `design`, each at `sai/commands/design/steps/{step}.md`. The brief gives the goal and the closure criteria of its card, not a procedure: the change and mode, the run directory, `feedback_file` when available, and verified `inherited research:` (`<path> <sha256>` per line); it uses the cycle's pointer and report rules (the design worker has its own report directory, the cycle's Reports). Verify Design's mechanical proof at its last step.

**Design-lite brief template.** After the report envelope, fill the pointer from `design-steps@1`. Omit absent optional fields, including the research heading when there are no references.

```
Active step: {stage} — follow {next.follow}
Change: {change-name}
Mode: {first draft | rerun}
Goal: Deliver design.md with the verified Test Command and passing Design checks.
Run directory: {absolute plan run directory}
feedback_file: {absolute feedback path}
inherited research:
{path} {sha256}
Protected paths: {the protected paths of plan/cycle.md § Commit, one per line}
```

**Delivery.** Pass the final report's `Test Command:` and optional `Scoping idiom:` lines from `notes` to RED with any `feedback_file`. Answer `needs_input` on verification errors from the document, repository or `SAI_LEARNINGS.md`, otherwise follow the cycle's Questions. Dispose design-lite on accepted delivery after checks (`@sai/policies/subagent-coordinator.md` § Dispose, Last use); contrast uses a fresh worker.

**Spec defects.** A worker question that asks whether to amend `proposal.md` or `specs/**` in place is answered like any other question: when the change document (inside `/sai-plan`, where it is in your session), the specs, or the repository settles which side is right, answer `in-place` and record the assumption; when the correction is only a refinement of how the specs read, or nothing settles it, answer `route`. A `failed` report that names a spec defect the worker cannot patch is force majeure: escalate it with the options to continue designing from the specs as they are and to stop so the user can run `/sai-plan {name}` with the correction. The closing report names every correction the worker left for the spec segment.

### Phase 2: the plan tests and `tasks.md`

Dispatch plan RED always: it writes `tasks.md`, with or without tests.

Fetch `@sai/orchestration/workers/bindings/design-red-worker.md` and use it. The worker is `sai-2-red-worker`; its card is `sai/commands/design/red-worker.md`, and it takes its step file through `red-steps@1` like the fix RED. `reset` `red-steps@1`, and open the task message with `Active step: <stage> — follow <next.follow>` from the response (when the store fails, send `sai/commands/implement/steps/red-step.md`, its § Plan brief). The brief names the change, the mode (create, or update in place when the change already has plan tests), the run directory, the verified Test Command (or the sentinel `None — no test runner in this project`), the paths it may write (new test files, fixtures, helpers, the stubs, the existing tests inside the bound of its card, `tasks.md`, and `design.md` for its Decision corrections), and the path `SAI_LEARNINGS.md` when that file exists at the project root. The plan RED worker has its own report directory, the cycle's Reports. Its `plan_tests` and `modified_tests` fields carry the facts below. It owns the Decisions of `design.md` from its start: a Decision it corrects is declared in its `notes`; a correction that would change the specs or the scope returns as `needs_input`.

**Plan RED brief template.** Send after the report envelope. Fill the pointer from `red-steps@1` or use the fallback above. Omit absent optional fields.

```
Active step: {stage} — follow {next.follow}
Change: {change-name}
Mode: {create | update in place}
Run directory: {absolute plan run directory}
feedback_file: {absolute feedback path}
Test Command: {the verified Test Command from design-lite, or None — no test runner in this project}
Scoping idiom: {the scoping idiom from design-lite, when delivered}
Writable paths: {authorized paths from the list above, one per line}
SAI learnings: {absolute path of SAI_LEARNINGS.md, when it exists at the project root}
Protected paths: {the protected paths of plan/cycle.md § Commit, one per line}
```

**No tests apply.** For non-testable changes or the sentinel, RED writes no tests. For every closure-only plan, including removal of the last test, check each `**Closure criterion**`, modified tests and the artifact gates. Skip test acceptance, scenario coverage and write-back.

**Acceptance (E3).** Verify RED's proof per Plan validation against the accepted report and project root. Route failures to plan RED as `plan-tests` attempts. If the specs and code justify an unflagged pass as a guard, record the assumption and supply `--guard` to write-back.

**Modified tests (E5).** Use `plan-git.js snapshot` before and `scope` after each RED intervention, passing the accepted RED report itself as `--changes-report <report> --report-command implement` (its `changed_files` and declared `out_of_scope_fixes` are read from the file, never retyped), with `--test-fixes`, and, as `--test` entries, the paths the brief let it write: the stubs, its new tests, fixtures and helpers, and the existing tests its `modified_tests` lists. `scope` accepts the declared fixes too (`out-of-scope-fixes.md`). An existing-test edit neither listed nor declared then comes back out of scope. Each edit listed in `modified_tests` needs a listed reason naming a real signature that the stubs change or remove, or a real scenario that the specs MODIFY or REMOVE. A removed test is never a runnable citation in `tasks.md`; a step left with no test uses a closure criterion. Return attributable unlisted or out-of-bound edits to RED as `plan-tests` attempts. Leave unrelated work alone.

**Scenario coverage (E6).** Verify RED's coverage per Plan validation. Route missing or ambiguous scenarios to plan RED with their titles as `plan-tests` attempts; a tool error is obstacle `scenario-coverage`.

**Write-back.** When the tests, the modified tests, and the scenario coverage are accepted, run `node <tool-path> writeback {name} --input-file <accepted report file> --json --cwd <project-root>` for `file-manifest.js`, adding one `--guard "<test path> :: <test name>"` for each test you decided above to accept as a guard. It replaces the empty `**Tests**:` field of every tested step in `tasks.md` with `**Tests**`, `**Test Command**`, and the `[regression guard]` marks, and it is idempotent: run it again after every later plan RED report, always with the last accepted report and the same `--guard` list. A non-zero exit is an obstacle of `plan-tests`: a step the report omits or names wrongly, or a `tasks.md` the tool calls earlier-format, goes back to plan RED. You never write those fields or marks by hand.

**Gate failures (E8).** After applicable write-back, run all applicable gates yourself (OpenSpec, cited paths, manifest, coverage, proof). Send design, tasks or test failures to live plan RED, or a fresh worker of that binding with a hand-over. Authorize the specific gate repair in the brief, including non-Decision fixes in `design.md`. No round returns to design-lite.

**Unwritable tests (E5).** For RED's `needs_input` on untestable or contradictory scenarios or a Decision affecting specs or scope, apply Spec defects above. For `in-place`, amend the agreed text yourself and rerun `openspec-validate` successfully before resuming RED. Otherwise route the defect to Spec; never waive it with a closure criterion.

### Mechanical checks and review criteria

**Integrated validation.** Before closing Design, confirm its segment proof against the post-write-back tree, continuing plan RED (which is alive until Design closes) for stale checks. Under `expert=no`, also require the integrated final proof, including applicable whole-solution compile; obtain missing checks from plan RED and stop immediately on a failed final check. With an expert the Plan stage owns the final gate.

**Review criteria.** The plan expert agent (`plan/coordinator.md` § Plan stage) applies these criteria to the whole plan. Fidelity to the approved scope (every requirement and scenario of the specs reaches a step of `tasks.md` and a plan test or a closure criterion that covers it, each scenario with a test that carries its title, or, for a change with `skip_specs: true`, every statement of the proposal's What Changes does, and the design honors the proposal's intent); excess scope (no task, decision, test, or stub beyond what the specs ask for); internal consistency (decisions match tasks, `design.md` holds no Open Question, no `## Target State`, and no function body or restatement of what a test or a stub says, each tested step cites its tests, which the write-back wrote, or carries its closure criterion with its files, each test asserts what its scenario states and proves it, with no assertion that a stub could satisfy, and tasks are feasible and testable); and consistency across artifacts (paths and names agree between `design.md`, `tasks.md`, the stubs, the tests, and the specs).

## Close

Return Design's summary, accepted test and modified-test evidence, closure-only steps, assumptions, plan RED's Decision corrections, notices, unresolved spec corrections and skips to Plan per the cycle's Closing a segment. Report applicable RED as expected to fail until Build.

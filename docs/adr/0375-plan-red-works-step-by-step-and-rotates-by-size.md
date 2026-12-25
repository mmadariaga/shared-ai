# ADR 0375: Plan RED works step by step from a provisional tasks.md and rotates by context size

<!-- adr-index: amends 0361 -->

## Status

Accepted. Amends ADR 0361, whose order inside the design segment it changes: the design worker now writes a provisional `tasks.md` before plan RED starts, and plan RED completes that file one step at a time instead of writing the whole plan in one turn. ADR 0361 otherwise stands, including the design-lite and plan RED roles, the deterministic write-back, and the File Manifest location.

## Context

The Plan RED worker (`sai-2-red-worker`) wrote the stubs and the failing tests of the whole change in one long-lived session, then wrote `tasks.md`. Nothing limited how large its context grew. In the telemetry of one real project, 6 of 13 Plan RED runs averaged 300k tokens of context or more per request. The GREEN worker already rotates by context size, but Plan RED had no step boundary at which to rotate. ADR 0361 made plan RED write `tasks.md` after its tests, so the plan had no per-step unit that a successor could pick up.

## Decision

The design segment cuts the plan RED work at the step boundaries of `tasks.md`, and a successor takes over between steps when the context is above the threshold. The code does this now:

1. **The design worker writes a provisional `tasks.md`.** After `design.md` is verified, the design worker writes `tasks.md` (`sai/commands/design/steps/design.md` § Provisional tasks.md). It groups every scenario of the specs into steps, each step carries its title, one unchecked task line, an empty `**Tests**:` field, and a temporary `**Scenarios**:` field of exact scenario titles, and line 1 is the incomplete-plan marker `<!-- sai-plan: incomplete -->`.
2. **Plan RED takes one step per turn.** The coordinator sends the first pending step with its scenario titles. The worker writes the stubs and tests of those scenarios and reports that one step. It may correct a finished step's test when a later step forces it, and it may split, merge, or reorder pending steps, naming each change in its notes. `file-manifest.js writeback` writes the step's `**Tests**` and `**Test Command**`; its result `plan` says `incomplete` while a pending scenario-bearing step remains. The write that covers the last one is final: it removes the marker and every `**Scenarios**` field and says `complete`.
3. **A change with no scenarios closes in one turn.** Plan RED completes `tasks.md` in one turn and reports an empty `plan_tests`; the write-back then removes the marker. No per-step turns and no rotation happen.
4. **An incomplete plan blocks the build and routes the status.** `file-manifest.js startable` refuses a provisional `tasks.md`, so `/sai-build` does not run it, and `/sai-status` names `/sai-plan` as the next command. A resumed run continues at the first pending step.
5. **Plan RED rotates by context size, as GREEN does.** After a step closes, while a scenario-bearing step is pending, the coordinator replaces the plan RED worker when its context is above `plan.redHandoffTokens`. The rotation rules live in `sai/policies/context-rotation.md`, shared with `implement.greenHandoffTokens`. Both default to 200000 tokens; a value set in the project settings is kept.
6. **The plan state records the handoff.** `plan-run@1` gains the `handoff` and `handoff-received` events and the worker handle records of `implement-run@1`, so a successor's registration and a pending hand-off survive a compaction.

On a new rerun, design restores provisional groups for step-wise verification, reusing existing tests. On an interrupted plan, it preserves accepted assignments. With none pending, RED resumes closure alone.

## Alternatives Considered

- **One batch per spec file.** Rejected: a step is a better logical unit than a spec file, and `/sai-build` already implements by step.
- **One cut before `tasks.md` is written.** Rejected: it does not limit the test-writing phase, which is where the context grows.
- **A cut in the middle of a turn.** Rejected: a worker routed through opencode receives no message while it runs, so a mid-turn rotation cannot hand off cleanly.
- **Plan RED writes the provisional `tasks.md`.** Rejected in favor of the design worker, which the user chose. The design worker groups steps without knowing the interfaces, so plan RED may reshape pending steps (point 2).

## Consequences

- The design worker groups steps before any test exists, so plan RED may have to split, merge, or reorder pending steps; each such change is named in its report.
- A lower threshold means more frequent rotations for GREEN as well as Plan RED.
- One turn per step adds turns to the plan, with their time cost.
- The temporary `**Scenarios**` field is part of the provisional format; the final write-back removes it, so a complete `tasks.md` keeps the format ADR 0361 set.

## Provenance

Change `rotate-plan-red-by-step`, decision "Cut the Plan RED work at step boundaries of `tasks.md`: each step is a logical unit that `/sai-build` already uses."

Change `rotate-plan-red-by-step`, decision "The design worker writes the provisional `tasks.md`, as the user chose."

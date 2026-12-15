> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The `/sai-build` and Direct Build coordinators, and the direct-build and backfill workers, load several instructions at start that apply only on some runs or only at one late step: - `sai/policies/change-telemetry.md` (15.7k characters) is loaded at the start of every Direct Build run and used only at its close. - The Claude Code worker binding template fetches all of `opencode-dispatch.md` (6.8k), though only § Route applies unless the route answers `opencode`; the opencode template already reads only its route section. - `sai/policies/stage-machine.md` carries § Explore movement and § Explore pause and close (6.1k), which `/sai-build` never uses. - § Expert review checkpoint of `sai/commands/build/coordinator.md` (4k) and the expert review worker binding of the Direct Build coordinator load even when the answer is `no`; no run of the last 4 days used expert review. - The direct-build and backfill worker cards mention `issue-format.md` § Change document, and the workers load the whole 22.3k file (29 of 35 direct-build workers and 24 of 35 backfill workers in the last 4 days).

## What Changes

- Each of these instructions loads only on the runs and at the step where it applies.
- I4: `sai/commands/explore/direct-build-worker.md`, `sai/commands/backfill/worker.md`, and `sai/commands/backfill/instructions.md` turn their mention of `issue-format.md` § Change document into an explicit section read of that section.
- I5: `sai/commands/explore/direct-build-coordinator.md` replaces its header `Fetch` of `change-telemetry.md` with a `Fetch?` in the **Change telemetry** step of § Close, as `sai/commands/build/coordinator.md` already does.
- I6: `sai/orchestration/workers/bindings/claude/standalone-worker-template.md` mirrors the opencode template: a section read of § Route of `opencode-dispatch.md`, and a `Fetch?` of the full file when the route answers `opencode`.
- I7: § Explore movement and § Explore pause and close of `sai/policies/stage-machine.md` move to a new `sai/policies/stage-machine-explore.md`, which the explore instructions and `sai/policies/stage-machine-direct-build.md` load, following the precedent of the split in #630; `stage-machine-direct-build.md` and `sai/policies/stage-machine-documents.md` repoint their references to § Explore movement to the new file.
- I8: § Expert review checkpoint of `sai/commands/build/coordinator.md` moves to its own file under `sai/commands/build/`, with a `Fetch?` when the answer is `auto` or `ask`; § Expert review answer stays, because every run resolves the answer. In `direct-build-coordinator.md`, the expert review worker binding becomes a `Fetch?` at Step 6c.
- I9: The existing, tracked `test/build-load-cap.test.js` records the exact start size per role and harness for the build and Direct Build coordinators and the GREEN, fix RED, review, direct-build, backfill, and archive workers, following the structure of `test/plan-load-cap.test.js`. The file is updated, not created.

## Capabilities

### New Capabilities
- None

### Modified Capabilities
- None

## Impact

Edge cases agreed for this change:
- E6: The direct-build and backfill workers read only § Change document of `issue-format.md`; no other section of that file enters their context.
- E7: The Direct Build coordinator loads `change-telemetry.md` only at its close, when the archive worker returns a clean `completed` result; a run that stops earlier never loads it.
- E8: On Claude Code, the worker binding template reads only § Route of `opencode-dispatch.md`, and reads the rest only when the route answers `opencode`, before it creates, continues, or disposes the worker.
- E9: With `--expert-review no`, neither the expert review sections of `build/coordinator.md` nor the expert review worker binding of Direct Build enters context; with `auto` or `ask` they load when the run reaches the checkpoint.
- E10: The explore sections of `stage-machine.md` leave the load path of `/sai-build`; `/sai-explore`, its Direct Build route in the same session included, and `/sai-direct-build` keep loading them, and no reference to § Explore movement is left pointing at `stage-machine.md`.

Scope of this change:
- The Direct Build coordinator loads `change-telemetry.md` only at its close, after a clean `completed` result of the archive worker.
- On Claude Code, a worker binding reads only § Route of `opencode-dispatch.md`, and the rest of the file only when the route answers `opencode`.
- `/sai-build` no longer loads the explore-only sections of the stage-machine policy; `/sai-explore`, its Direct Build route, and `/sai-direct-build` still load them.
- With the expert review answer `no`, neither the build expert review checkpoint nor the Direct Build expert review worker binding enters context.
- The direct-build and backfill workers read only § Change document of `issue-format.md`.
- The start budgets of `test/build-load-cap.test.js` record the new sizes.
- Claude Code and opencode follow the same loading rules.

Non-goals of this change:
- No change to the telemetry, the routing, the expert review, or the stage-machine behavior.
- No change to the backfill interview phases or to `backlog-implementation-start.md`, which this exploration did not verify.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Proposal Research Documentation

**Local files**:
- None

**External URLs**:
- None

## Additional Notes

Decisions agreed for this change:
- § Expert review answer stays in `build/coordinator.md`, because every run resolves the answer at Start; only the checkpoint moves out.
- The explore sections of the stage-machine policy move to their own file rather than gaining a conditional read, following the file split of #630.

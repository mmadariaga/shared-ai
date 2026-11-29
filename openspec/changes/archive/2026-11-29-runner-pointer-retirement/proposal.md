> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The capability corpus still asserts a shared command runner that routes step pointers through an optional `step_machine` adapter field declared next to `progress_plan` and `recovery_policy`. No such artifact exists in the tree: `sai/orchestration/` holds only `workers/`, `sai/policies/stage-machine.md` states that no card declares a `step_machine` field, and the wiring check requires the set of declaring coordinators to be empty. A reader or an agent that follows those requirements rebuilds a deleted contract, and the same assertion survives in the two retired requirements, in the sibling capability specs, and in the installed task-list policy.

## What Changes

- `runner-pointer-extension` is retired: both of its requirements move to `## REMOVED Requirements`, and the change declares `retire_capabilities: true` so the archive deletes the emptied capability.
- Six capabilities stop declaring the closing literal `Active step: none — complete remaining work and return your terminal result.` and define `next.follow: none` as the only closing signal: `coordinator-step-pointers`, `implement-coordinator-step-pointers`, and the `accessibility-`, `performance-`, `review-`, and `security-standalone-loading` specs.
- Every remaining requirement that named a shared command runner or an adapter declaration now names the live subject — the coordinator, the phase contract, or the card — and follows the wording of `sai/policies/stage-machine.md` § Step machines.
- The first requirement of `design-coordinator` is rewritten once, dropping its `recovery_policy` declaration and its overview clause.
- The spec and audit phases declare their own progress plans: the adapter-declared requirements are removed and replaced by command-declared requirements that carry the same ids, labels, and closed envelope.
- `sai/policies/todo-structure.md` governs the task list for a routed phase that declares its `progress_plan` and drives its routing-only step machine, with no adapter declaration left in its scope sentence.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `runner-pointer-extension`: retired; both requirements are removed and the emptied capability is deleted at archive.
- `coordinator-step-pointers`: the two-line continuation derives from the coordinator's own step machine, and the closing signal is `next.follow: none`.
- `implement-coordinator-step-pointers`: the closing signal is `next.follow: none`, not the retired literal.
- `step-pointer-task-disclosure`: every coordinator that drives a step machine sends the first filed step pointer and the task follows its card.
- `sai-1-routing-pointers`: a visual progress plan and a step machine stay independent declarations of a routed phase, with no runner.
- `progress-plan-declaration`: a routed phase declares the progress plan itself, not an adapter.
- `progress-render-act`: a declared progress plan re-renders the task list, with no adapter-owned plan.
- `routed-phase-panel-binding`: a command that declares no progress plan renders no plan-based task list.
- `stage-machine-common-policy`: the common policy binds a coordinator that drives its machine from its card.
- `step-machine-progress-emit`: a coordinator that drives a step machine pipes the progress payload into the progress emit.
- `payload-validation-fidelity`: the coordinator passes every worker payload to the validator exactly as received.
- `harness-panel-render-binding`: the coordinator validates and registers the progress event before the panel update.
- `todo-list-progress-rendering`: the same-turn task-list update and continuation need no runner reference.
- `worker-failure-classification`: routing diagnoses, `Cause Locus`, and repair verification belong to the coordinator.
- `sai-build-command`: the build coordinator executes the three segments.
- `accessibility-standalone-loading`, `performance-standalone-loading`, `review-standalone-loading`, `security-standalone-loading`: the terminal done state is `next.follow: none`.
- `design-coordinator`: the first requirement keeps the design worker's main artifact ownership and drops the recovery-policy declaration and the overview clause.
- `progress-event-lifecycle`: the progress event belongs to a phase that declares a plan.
- `coordinator-progress-ownership`: the coordinator initializes the invocation-scoped plan from the phase declaration.
- `spec-progress-plan`: the spec phase declares its six-step plan.
- `audit-command-progress-plans`: the audit commands declare their five-step plans.
- `single-string-invocation-envelope`: a declared plan stays coordinator-owned invocation state.
- `worker-lifecycle-protocol`: audit workers share the progress extension when their phase declares a plan.

## Impact

- New files: `openspec/changes/runner-pointer-retirement/.openspec.yaml`, `proposal.md`, and one delta spec under `specs/<capability>/spec.md` for each capability listed above.
- Modified at archive: `openspec/specs/runner-pointer-extension/spec.md` is deleted by the declared retirement, and each listed capability replaces the requirements its delta carries.
- Modified: `sai/policies/todo-structure.md` rewrites its scope sentence so the task list is governed for a routed phase that declares its `progress_plan` and drives its routing-only step machine, with no adapter declaration.
- No change to cards, tools, the schema, or the install manifest; the wiring, schema, and archive checks that assert an absence stay as they are.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

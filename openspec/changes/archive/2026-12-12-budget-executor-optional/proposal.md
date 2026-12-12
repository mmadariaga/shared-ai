> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The SAI instruction library required the budget executor as the runner of command runs: command cards, policies, and five specifications named it with wording such as "through the budget executor", so every verification was coupled to one agent and the coordinator had no choice. The coupling spread because the specifications asserted the dispatch, so the mandate could not be relaxed in one card. The agent description, the only text that guides a spontaneous choice, named neither the cost advantage of the executor nor when not to use it.

## What Changes

- The budget-executor agent description is the same text in `agents/claude/budget-executor.md` and `agents/opencode/budget-executor.md`: it names the cheap model, adds `git` to the command goals, and states that verbose CLI commands whose result or small subset suffices go to the executor while short commands whose full output is needed stay on the session shell.
- Command cards and policies state the command and its required result without naming a runner: the design, spec, plan, implement, review, and Direct Build coordinator cards and `sai/policies/test-execution.md` run their checks and tests where the executor was only a designation.
- Where the budget executor was the only named way to run or write, the text names the session shell: the plan run files that Explore follows, the Direct Build git mutations and run files, and the Explore no-write exception.
- Every verification keeps its required facts and closing conditions; only the runner designation is removed.
- `sai/policies/investigation-batch.md` speaks of command-runner dispatches: the batching rule and its cap of 2 apply to delegated dispatches, commands the session runs in its own shell are not dispatches, and batching requires no delegation.
- Disposal text says "each one-shot helper" where it said "each executor"; the executor's own contract, both harness bindings, the `--report-dir` transport, `warming: false`, and disposal after its result stay unchanged.
- The six affected capabilities change: five replace the dispatch with the observed result (`decision-record-creation`, `design-plan-tests`, `direct-build-suite-gate`, `implement-green-cycle`, and `plan-segment-cycle`), and `explore-executor-investigation` loads the rule before the first command-runner dispatch and counts only delegated dispatches toward its cap.
- `docs/skills.md` and the regenerated flow-diagram load trees describe the neutral flow.
- The build load caps, the generated-agent hash, and the flow-diagram labels are updated to match the new text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `decision-record-creation`: the Direct Build ADR/DDR order no longer names an executor for the inventory and numbers; the implementer still writes exactly the ordered records and index entries.
- `design-plan-tests`: plan tests and the scenario coverage check keep the same acceptance facts and obstacle behavior, without prescribing a runner.
- `direct-build-suite-gate`: the suite gate obtains the observed test results without naming a runner; the requirement that an executor runs the full test suite is removed and replaced by the result requirement.
- `explore-executor-investigation`: the investigation-batch rule loads before the first command-runner dispatch, its cap of 2 applies to delegated dispatches and never to commands the session runs in its own shell, and batching requires no delegation.
- `implement-green-cycle`: the plan-test check and verification-only checks keep the same required results, without prescribing a runner.
- `plan-segment-cycle`: the segment's mechanical checks keep the same closing conditions; a failing check remains an obstacle, not a finding.

## Impact

- `agents/claude/budget-executor.md` and `agents/opencode/budget-executor.md`: the identical agent description.
- `sai/commands/design/coordinator.md`, `sai/commands/spec/coordinator.md`, `sai/commands/plan/coordinator.md`, `sai/commands/plan/cycle.md`, `sai/commands/implement/coordinator.md`, and `sai/commands/review/coordinator.md`: runner-neutral checks, test runs, and disposal wording.
- `sai/commands/explore/body.md`, `sai/commands/explore/instructions.md`, `sai/commands/explore/direct-build-coordinator.md`, and `sai/commands/explore/steps/pipeline-plan-unattended.md`: command-runner loading and the session-shell run and write points.
- `sai/policies/investigation-batch.md` and `sai/policies/test-execution.md`: the command-runner batching terms and the runner-neutral test run.
- `docs/skills.md`, `docs/internal/flow-diagrams/commands/*.md`, `docs/internal/flow-diagrams/coordinators/*.md`, and `docs/internal/flow-diagrams/workers/budget-executor.md`: the neutral flow text and regenerated sizes.
- `test/build-load-cap.test.js`, `test/claude-default-preset-alignment.test.js`, and `test/helpers/flow-diagrams.js`: the updated expectations.
- `openspec/changes/budget-executor-optional/specs/decision-record-creation/spec.md`, `openspec/changes/budget-executor-optional/specs/design-plan-tests/spec.md`, `openspec/changes/budget-executor-optional/specs/direct-build-suite-gate/spec.md`, `openspec/changes/budget-executor-optional/specs/explore-executor-investigation/spec.md`, `openspec/changes/budget-executor-optional/specs/implement-green-cycle/spec.md`, and `openspec/changes/budget-executor-optional/specs/plan-segment-cycle/spec.md`: the six capability deltas.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

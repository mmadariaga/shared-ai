> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` Direct Build coordinator card (`direct-build-coordinator.md`, section 7, second pass) box by box. It describes decisions already made, not ones being proposed.

## Why

`sai/commands/explore/direct-build-coordinator.md` (66.2k, always loaded by `/sai-explore`'s Direct Build route and by `/sai-direct-build`) restated its policies, repeated loads its callers already made, kept stale text, and spelled out deterministic sequences in prose. The walk logged:

- **Redundant loads.** `public-chat`, `tool-resolution`, `tool-results`, `stage-machine`, and `stage-machine-documents` are loaded by both callers before the card; `budget-executor` has no dispatch in the card; `repository-artifact-scope` is the implementer's; the cache-warming partial read and the `worker-lifecycle` fetch are carried by every worker binding.
- **Restated policies.** The suite gate's command, selection, run, and classification (`test-execution.md`); the run-state fields and every store event's fields (`--help direct-build-run@1`); the store failure handling (`stage-machine.md` § Degraded mode); the guard-window mechanics (`no-commit-guard.md`); the expert answer sources (`expert.md` § The answer); the backfill interview, transfer, and execute behavior (backfill worker card); the archive worker's order handling (archive worker card); obstacle budgets and hand-over rules (`obstacle-escalation.md`).
- **Stale text.** An empty Step 2 (the functional review left in fc5fcb61) still listed in `direct-build-run@1`, the obstacle list, and the POC lane; "exactly one final local commit" against the per-stage temporary commits; the two-commit report and the "Terminal functional review" item of the closing report; run-state names nothing reads (`validated_execution_order`, `execution_state`, `direct_build_commit_authorized`); the Step 2b explorer; the Backfill convergence placed at both Step 6c and Step 6d.
- **Prose computations.** The implementer's writable-paths rule, the `.openspec.yaml` and proposal checks, the archive execute order, the closing-footer amendment loop, and the publication draft state were each a computation the coordinator redid by hand.

## What Changes

- **Card.** Rewritten top to bottom (66.2k → about 23k): a write-scope rule and a caller-neutral role, § Goal with the stage-commit and final-commit authorization, § Start with caller-aware verification, § Run state as one rule plus a compact emit schedule, § The run with the window schedule (five windows), Steps 1, 2b, 3-8 at their own scope, and § Close with telemetry, publication from the run view, the slice transition, and the report sections the closing-report policy does not already own. The autonomy-audit log is now a conditional fetch.
- **Tools.** `change-document.js watch-paths` writes the implementer's writable-paths file; `validate-backfill-drafts.js validate` checks the `.openspec.yaml` canonical form and the proposal structure (`draft-structure-invalid`); `archive-plan.js --help` documents the plan's fields, `archive-plan.js order` prints the archive execute order, and `archive-plan.js footer --amend` amends and re-checks the commit itself; the `explore-slice@1` run view derives `publish_pr_as_draft` and `pending_other`; `direct-build-run@1` drops `step-2`. Each tool's help carries an example a test runs through it.
- **Other prompts.** `/sai-direct-build` loads `remember.md` itself and keeps a shorter Start step 5; `direct-build-resume.md` loads a role's binding before continuing or replacing its worker; `direct-build-expert.md` § Report carries the expert report lines; `poc-lane.md` loses its Step 2 reference; `route-selector.md` says the continuation answer covers the stage commits and the final commit; `/sai-backfill` step 1 is the validator call; `archive/instructions.md` § The plan points to the tool's help; `change-telemetry.md` loses the fix-loop sentence; `implementation-closing-report.md` loses its functional-review item; `backfill-draft-validation.md` names `draft-structure-invalid`.
- **Record.** ADR 0280.

## User-visible differences

None, except the `/sai-explore` page, which no longer says the publication follows a telemetry commit.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

See the spec files changed in this commit under `openspec/specs/`.

## Impact

- `sai/commands/explore/direct-build-coordinator.md`, `direct-build-resume.md`, `direct-build-expert.md`, `steps/poc-lane.md`, `steps/route-selector.md`; `sai/commands/direct-build/coordinator.md`; `sai/commands/backfill/coordinator.md`; `sai/commands/archive/instructions.md`; `sai/policies/change-telemetry.md`, `implementation-closing-report.md`, `backfill-draft-validation.md`.
- `sai/tools/change-document.js`, `validate-backfill-drafts.js`, `archive-plan.js`; `sai-state/machines/explore-slice.js`, `direct-build-run.js`; their tests.
- `docs/adr/0280-direct-build-card-sequences-live-in-tools.md`; `docs/commands/sai-explore.md`; flow diagrams of the Direct Build coordinator, `/sai-direct-build`, and `/sai-explore`.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.

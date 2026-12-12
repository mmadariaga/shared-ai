> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The feature that hands a finished draft to a second agent was called "Expert review", but the expert does not review it: it takes ownership of the draft and finishes it, and the agent that produced the draft reviews the expert's version. The noun also named a different surface — the review segment, `review.md`, the review worker, and `/sai-deep-review` — so a reader could not tell the expert's corrections from a review. The setup menu promised an "independent review" and the README promised that a cheap model drafts and an advanced model finishes, but the expert's model is configured separately and `/sai-explore` drafts in the main session, so the promise did not hold.

## What Changes

- The live feature name is **Expert agent** across the installed commands, cards, policies, settings tool, setup menu, current documentation, and live capability specs. The expert takes over a completed draft and finishes it within the approved scope; the review segment keeps the word "review".
- **BREAKING** The project settings keys become `expert.explore`, `expert.plan`, `expert.build`, and `expert.deepReview`, each taking `no`, `auto`, or `ask`. The old `expertReview.*` keys are unknown, and no alias, shim, or migration path reads them.
- **BREAKING** The command flag becomes `--expert [no|auto|ask]` on `/sai-plan`, `/sai-build`, `/sai-direct-build`, and `/sai-deep-review`, where a bare flag is `auto`. The old `--expert-review` token is handled as an unknown argument by each command, `/sai-explore` takes no flag, and `/sai-deep-review --unattended` rejects an explicit `ask` with `Cannot start /sai-deep-review: --unattended takes no --expert ask.`
- **BREAKING** The run-state fields become `expert_answer` and `expert_checkpoint` in `plan-run@1`, `implement-run@1`, and `direct-build-run@1`. The old `expert_review` and `expert_review_checkpoint` fields are no longer read, the worker record role becomes `expert`, and the machine ids keep their version.
- The setup menu section is titled `Expert agent` and lists Explore, Plan, Build, and Deep review. Its four signed-off help lines state that an independent expert agent takes over and finishes the work, and the three behavior labels are `No, never bring in the expert`, `Bring in the expert, then ask me which corrections to keep`, and `Bring in the expert and apply its corrections`; `Ask me before running (default)` stays the absent-key label between `no` and `ask`.
- The worker-matrix phase becomes `expert` (the binding stem `expert` and the worker contract `sai/commands/expert/worker.md` do not change). The cards are renamed to `sai/commands/build/expert-checkpoint.md` and `sai/commands/explore/direct-build-expert.md`, and `sai/install-manifest.json` retires the old installed copies by managed hash so an upgrade removes an unedited copy and preserves a locally edited one.
- The live capability ids are renamed to `expert-answer`, `expert-worker`, `build-expert-stages`, and `plan-whole-plan-expert`. All 23 live capability specs that named the feature state the new name; archived records keep their wording.
- The explore checkpoint question reads the signed-off text starting `Hand these change documents to the expert agent before we choose a route?`, and the closing lines read `Expert agent: no findings.` and `Expert agent: reported High=1 Medium=2 Low=0; accepted High=1 Medium=0 Low=0`. The unpresentable-question literals name `--expert` and the applicable `expert.*` key.
- The README cost story now promises independence and ownership — one agent drafts, an independent expert agent finishes — and stops promising an advanced model; `docs/`, the regenerated flow diagrams, and a new DDR 0166 record the rename.
- **BREAKING** `package.json` and `package-lock.json` move to `2.0.0`. There is no shim, alias, or migration path for any old name.
- Tests are updated to the new literals and paths; a new surface test pins the signed-off closing lines and question literals, and the upgrade tests cover the two retired cards.

## Capabilities

### New Capabilities

None

### Modified Capabilities

- `expert-answer`: the per-command answer that decides whether the expert takes over, with its sources, flag, recorded fields, triggers, and reconciliation, under the new name.
- `expert-worker`: the routed worker that takes ownership of a completed draft and finishes it within the approved scope.
- `build-expert-stages`: the expert stage and the review stage of `/sai-build`, with the expert's renamed card.
- `plan-whole-plan-expert`: the one plan-stage expert pass over the whole plan.
- `contract-tool-capabilities`: the capability profiles that name the expert role.
- `crystallization-reference-precheck`: the reference precheck of a document amended at the expert checkpoint.
- `deep-review-audit-selection`: the Start round that resolves the expert answer and selects audits.
- `deep-review-command`: the `/sai-deep-review` run that consumes the answer and the flag.
- `direct-build-command`: the `/sai-direct-build` run, its flag, and its held answer.
- `direct-build-commit-coverage`: the temporary commits around the Direct Build checkpoint.
- `direct-build-run-state`: the recorded `expert_answer` and `expert_checkpoint` fields.
- `direct-build-suite-gate`: the suite-gate wording tied to the expert checkpoint.
- `explore-direct-build-no-specs`: the no-specs route that converges after the checkpoint.
- `explore-pipeline-selector`: the route selector's expert checkpoint.
- `explore-pipeline-supervision`: the supervised route that dispatches the expert and loads its binding at Step 6c.
- `explore-plan-route`: the Plan route that resolves the answer without asking.
- `mode-specific-explore-todo`: the route progress item that handles the checkpoint.
- `outcome-benchmark`: the benchmark launch command that names the expert pass.
- `plan-coordinator-agent`: the worker-matrix position after the expert role.
- `project-settings`: the four `expert.*` catalogue keys with their values, labels, absent text, and warnings.
- `project-settings-screen`: the Expert agent section title, the four help lines, and the three behavior labels.
- `sai-build-command`: the `/sai-build` run, its closing report, and its no-expert path.
- `test-execution`: the shared test policy the expert checkpoints use.

## Impact

- **New files**: `docs/ddr/0166-expert-agent-rename-and-clean-break.md`, `sai/commands/build/expert-checkpoint.md`, `sai/commands/explore/direct-build-expert.md`, `test/expert-agent-surface.test.js`, and the retired-card fixtures under `test/fixtures/retired-expert-cards/`.
- **Modified files**: `README.md`, `package.json`, `package-lock.json`, `benchmark/docker-backend.js`, `bin/install-manifest.js`, `bin/model-customization.js`, `bin/project-settings-screen.js`, `bin/worker-matrix.js`, the four `commands/claude/sai-*.md` wrappers and their `commands/opencode/` mirrors, `docs/` (commands, DDR index, regenerated flow diagrams, models, on-demand commands, project settings, review triage, sequential pipeline, tool capabilities, benchmark), the 23 live capability specs under `openspec/specs/`, `sai-state/machines/direct-build-run.js`, `sai-state/machines/implement-run.js`, `sai-state/machines/plan-run.js`, `sai-state/machines/run-core.js`, the build, deep-review, design, direct-build, expert, explore, implement, plan, and spec cards under `sai/commands/`, `sai/install-manifest.json`, `sai/policies/expert.md`, `sai/policies/test-execution.md`, `sai/policies/worker-lifecycle.md`, `sai/tools/project-settings.js`, and the test files that pin the affected literals, paths, and hashes.
- **Renamed and retired paths**: `sai/commands/build/expert-review-checkpoint.md` becomes `expert-checkpoint.md`, `sai/commands/explore/direct-build-expert-review.md` becomes `direct-build-expert.md`, and the four live spec directories `expert-review-answer`, `adversarial-expert-review`, `build-expert-review-stages`, and `plan-whole-plan-expert-review` become `expert-answer`, `expert-worker`, `build-expert-stages`, and `plan-whole-plan-expert`; the installer retires the installed copies of the two old cards on both harnesses.
- Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

- The old keys produce the generic unknown-setting warning; the change adds no rename hint.
- The absent label stays `Ask me before running (default)`.
- The README stops promising "an advanced model"; the Model customization section keeps the model choice.
- Historical records and the published texts of archived changes keep the old wording.
- The signed-off menu copy is quoted in Scope; an implementer copies it exactly.

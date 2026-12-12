> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

`/sai-explore` reaches `/sai-plan` through two routes: an embedded Plan - Unattended route that dispatches a plan coordinator subagent from the same chat, and a Manual hand-off that prints a command for another chat. The embedded route duplicates the standalone command's contract, adds a subagent layer that requires `experimental.subagent_depth 3`, and carries its own coordinator, report, telemetry, validation, and state-machine surfaces. The post-crystallization questions also ask route-specific details — branch, base, and publication — before the route is known, so every exploration crosses three question rounds, and a `next-slice` token advances only the routes that track slices.

## What Changes

- **BREAKING**: The unattended Plan route is removed. Explore offers exactly three routes after crystallization — `Direct build`, `Plan`, and `Parar` — with stable identities `direct-build`, `plan`, and `stop`.
- The former Manual route becomes the single `Plan` hand-off: it prints one example `/sai-plan` command for the first pending slice, using that slice's own importable backlog URL or its intro placeholder, and starts no worker, branch, publication, or wait.
- Route-specific questions are asked only after the route is chosen. The normal flow asks at most two native batches: the shared batch (backlog, assignment, route) and the Direct Build batch (branch, expert checkpoint, PR/MR publication, base, and auto-continue).
- The unattended Plan machinery is removed: `pipeline-plan-unattended.md`, the `sai-plan-coordinator` worker role, binding, agent files, capability profile, delegation entry, report command, telemetry command label, `--build-publish` hand-over, hand-off warming, and `next-slice`.
- `explore-slice@1` serves Direct Build only: no Plan mode, no Plan steps, no Plan parked cursors, and no `next-slice`. Direct Build keeps its slice inventory, its `direct-build` identity, and its Archive close.
- The standalone `/sai-plan` contract keeps its entry modes and loses only the subagent-mode branches, the report directory line, the report transport, the `--build-publish` override, and the `sai-explore-plan` telemetry command.
- The document transport (`--document-file`, `--document-hash`, and `sai-state block --export`) stays unchanged; Direct Build, issue import, the benchmark, and backfill keep using it.
- Documentation, specs, tests, and generated flow diagrams that pin the removed route or the old selector are updated in the same change.

## Capabilities

### New Capabilities

- `explore-route-picker`: the crystallization-close choice of exactly three routes (`Direct build`, `Plan`, `Parar`) through one native picker, with the exact-label gate and the delegated-work authorization it carries.
- `plan-handoff`: the `Plan` answer that prints one ready `/sai-plan` command for the first pending slice, with its own URL or its intro placeholder, and ends the invocation without dispatch.
- `question-batches`: the at-most-two-batch flow that asks shared questions before the route is known and route-specific questions only after the route is `Direct build`.

### Modified Capabilities

- `explore-route-choice`: the route question joins the shared batch, presents the new labels and identities, and stops treating `Plan` as a supervised dispatch.
- `explore-route-close`: the post-crystallization close asks the shared batch and the Direct Build batch instead of three rounds, and the branch base and publication questions move into the Direct Build batch.
- `explore-pipeline-selector`: the selector serves Direct Build only; the Plan and Manual route requirements, their identities, and their supervision state are retired.
- `explore-pipeline-supervision`: the Plan - Unattended supervision requirements are retired; the Direct Build route identity, slice-machine emits, and worker-binding loads are updated.
- `explore-slice-machine`: Plan transitions, the Plan cursor, and `next-slice` are removed; the machine serves Direct Build only.
- `crystallization-close`: the close presents the three new fixed titles and identities.
- `deferred-selector`: the deferred choice presents the new labels and identities through one native picker.
- `selector-copy`: the Plan-Unattended and Manual descriptions are replaced by the `Direct build`, `Plan`, and `Parar` copy.
- `selector-label-clarity`: the fixed labels become `Direct build`, `Plan`, and `Parar`.
- `explore-crystallization-language-gate`: the localized surface keeps the new route literals and the surviving command literals.
- `explore-crystallization-block`: the shared close hands off to the new three-route picker and the Plan hand-off.
- `harness-parity`: both harnesses present the new selector labels in the same order.
- `explore-chat-language`: the routed-worker chat-language line replaces the removed plan-coordinator clause.
- `explore-instruction-numbering-cleanup`: item 10 points to the Direct Build route and the Plan hand-off.
- `claude-default-preset-alignment`: the pinned Claude Code role table has 31 roles and the opencode projection has 38 entries with a new fingerprint.
- `contract-tool-capabilities`: the removed plan-coordinator profile grants nothing.
- `plan-segment-cycle`: the research hand-over no longer names the removed explore Plan route.
- `explore-plan-route`: retired; every requirement described the Plan - Unattended subagent route.
- `plan-coordinator-agent`: retired; the plan-coordinator role, binding, agent files, report transport, and profile are removed.
- `plan-unattended-chain-guard`: retired; the supervised Plan chain is removed.
- `explore-handoff-warming`: retired; the Plan hand-off arms no wait and `next-slice` is removed.
- `plan-terminal-close`: the explore terminal requirements are removed, and the build-hint fallback is kept for the standalone `/sai-plan`.
- `explore-publication`: the Plan hand-over of `--publish` and `--build-publish` is removed; the Direct Build publication answer remains.
- `plan-command`: the Explore Plan - Unattended hand-over, subagent report transport, and `--build-publish` override are removed from the standalone contract.
- `change-telemetry`: the `sai-explore-plan` command and Plan - Unattended execution segments are removed; Direct Build telemetry remains.
- `expert-answer`: the Plan - Unattended non-interactive expert rule is removed; the Direct Build and explore checkpoint rules remain.
- `route-owned-todo`: the Plan and Manual route projections are retired; Direct Build keeps its three-step projection, and `Plan` reports a single hand-off.
- `mode-specific-explore-todo`: the Plan and Manual projections are retired; Direct Build keeps its high-level stages and `Plan` exposes no slice.
- `explore-pre-route-actions`: optional preparation and the route question run in the shared batch, and the branch chain follows the batch answer.
- `explore-pre-crystallization-stages`: the post-crystallization close narrows to Direct Build Archive completion; `next-slice` is removed.
- `explore-preload`: the Plan-coordinator binding load is removed; only Direct Build bindings load at their dispatch points.
- `explore-instruction-delivery`: optional preparation and route selection are delivered together through the shared batch, not three rounds.
- `supervised-review-reporting`: the Plan - Unattended scope-observation report requirement is retired.
- `explore-context-isolation`: the delegated-write gate names the new route labels and the non-dispatching Plan answer.

## Impact

- Explore route and steps: `sai/commands/explore/steps/route-selector.md`, `pipeline-selector.md`, `slice.md`, `pipeline-direct-build.md`, `crystallization-protocol.md`, `crystallization-language-gates.md`, `poc-lane.md`, `review-loop.md`; `sai/commands/explore/body.md` and `instructions.md`.
- Removed step files: `sai/commands/explore/steps/pipeline-plan-unattended.md` and `sai/commands/explore/steps/handoff-warming.md`.
- State machines: `sai-state/machines/explore-slice.js` and `sai-state/machines/explore-idea.js`.
- Plan command: `sai/commands/plan/coordinator.md`, `sai/commands/plan/cycle.md`, `sai/commands/plan/issue-import.md`, and `commands/claude/sai-plan.md`.
- Install and matrix: `sai/install-manifest.json`, `bin/worker-matrix.js`, `bin/install-manifest.js`, `bin/install-flow.js`, `bin/capabilities.js`, `bin/doctor.js`, `bin/model-customization.js`, `configs/opencode.jsonc`, and `sai/presets/claude/[sai-default]-Claude.json`.
- Policies and tools: `sai/policies/cache-warming.md`, `change-telemetry.md`, `expert.md`, `issue-format.md`, `backlog-origin-transport.md`, `public-chat.md`, `worker-report-transport.md`; `sai/tools/change-telemetry.js` and `sai/tools/worker-report-validator.js`.
- Documentation and diagrams: `docs/commands/sai-explore.md`, `docs/commands/sai-plan.md`, `docs/commands/sai-direct-build.md`, `docs/commands/sai-archive.md`, `docs/project-settings.md`, `docs/doctor.md`, `GLOSSARY.md`, `README.md`, and the regenerated files under `docs/internal/flow-diagrams/`.
- Tests: `test/explore-slice-machine.test.js`, `test/change-telemetry.test.js`, `test/install-opencode.test.js`, `test/worker-matrix.test.js`, `test/worker-matrix-projection.test.js`, `test/model-customization-menu.test.js`, `test/claude-default-preset-alignment.test.js`, `test/install-claude.test.js`, `test/install-manifest.test.js`, `test/uninstall-execution.test.js`, `test/uninstall-enumeration.test.js`, `test/sai-state.test.js`, `test/build-load-cap.test.js`, `test/doctor-opencode-version.test.js`, `test/plan-publication.test.js`, and `test/worker-report-validator.test.js`.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

Every `/sai-plan` run of the last 10 days ran inside `/sai-explore` through the Plan - Unattended route, and the plan coordinator carried the whole exploration into planning: it entered with 200k–245k tokens and closed at 354k–445k, re-reading 46M–86M tokens in the plan phase while the plan instructions themselves are only about 40k tokens. Planning consumes only the change document, so the route now runs the plan coordinator as a routed subagent whose context starts from the exported document reference and the answers explore already resolved.

## What Changes

- The Plan - Unattended route opens a report directory and creates the routed `sai-plan-coordinator` subagent through its binding, handing it only `--document-file` and `--document-hash` plus the resolved `--publish`, `--build-publish`, and `--expert-review` answers; nothing of the exploration conversation reaches it.
- The plan coordinator card gains a subagent mode keyed on the `--report-dir` line: progress reports at each segment transition, `needs_input` for the force-majeure escalation, a `completed` report carrying `closing_report` and `build_command`, and a `cancelled` report on abort. Standalone `/sai-plan` keeps its in-session behavior.
- Explore maps each progress report to its `explore-slice@1` transition, relays escalations to the user and returns the answer to the same coordinator, prints the coordinator's closing report and build command verbatim, and ends the coordinator on stop, abandon, or retry before anything else.
- `worker-report-transport` gains the `plan-coordinator` command row with its `closing_report` and `build_command` role fields, and `worker-report-validator.js` gains the matching closed field set.
- The opencode `experimental.subagent_depth` floor rises from 2 to 3 in the sample config, the installer, and `doctor`; `doctor` also reports a project `opencode.json` that lowers the value. A creation opencode refuses with `Subagent depth limit reached` stops the route with a notice instead of falling back to an in-session run.
- The worker matrix gains the `plan-coordinator` role (`workerContract: sai/commands/plan/coordinator.md`, binding stem `plan-coordinator`) and its two managed projections; the Claude Code capability translation restricts a delegating agent's `tools` line to the `Agent(<target>)` form its profile names.
- Change telemetry of the route is recorded by the coordinator in subagent mode with `--command sai-explore-plan`.

## Capabilities

### New Capabilities

- `explore-plan-route`: the Plan - Unattended route creates the plan coordinator as a routed subagent, hands it only the document and the resolved answers, relays its escalations, maps its reports to the slice machine, prints its close, and ends it on stop or retry.
- `plan-coordinator-agent`: a routed `sai-plan-coordinator` agent on both harnesses whose contract is the plan coordinator card, with its subagent-mode report contract and its restricted delegation.

### Modified Capabilities

- `explore-pipeline-supervision`: the Plan - Unattended requirement now creates the coordinator subagent instead of following the coordinator card in the explore session.
- `plan-command`: the coordinator reports through the worker report transport when it runs as a subagent.
- `plan-terminal-close`: the route prints the coordinator's `closing_report` and `build_command` as received from its completed report.
- `change-telemetry`: the Plan route's telemetry is recorded by the routed coordinator with `--command sai-explore-plan`, and a subagent-mode coordinator is the run's owner, not a segment worker.
- `doctor-at-least-one`: the depth floor is 3, and a project `opencode.json` that lowers it is an error.
- `fresh-install-writes-both`: the fresh-install sample ships `experimental.subagent_depth` at 3.
- `opencode-config-messaging`: the existing-config message, the merge, and the template name and ensure depth 3.
- `existing-config-backfill`: an absent depth key is backfilled at 3.
- `adversarial-expert-review`: the matrix materializes sixteen worker bindings and sixteen managed agents.
- `explore-preload`: the Plan dispatch point loads the plan-coordinator binding.
- `contract-tool-capabilities`: the `plan-coordinator` profile and the restricted Claude Code `Agent(<target>)` forms.

## Impact

New repository files are generated, not authored: `sai/orchestration/workers/bindings/plan-coordinator-worker.md` on both harnesses and `agents/{claude,opencode}/sai-plan-coordinator.md`, all materialized from the worker matrix.

Modified repository files:

- `bin/capabilities.js`, `bin/doctor.js`, `bin/install-flow.js`, `bin/install-manifest.js`, `bin/model-customization.js`, `bin/worker-matrix.js`
- `configs/opencode.jsonc`
- `sai/commands/explore/steps/pipeline-direct-build.md`, `sai/commands/explore/steps/pipeline-plan-unattended.md`, `sai/commands/explore/steps/pipeline-selector.md`, `sai/commands/explore/steps/route-selector.md`
- `sai/commands/plan/coordinator.md`
- `sai/install-manifest.json`, `sai/policies/change-telemetry.md`, `sai/policies/worker-report-transport.md`, `sai/tools/worker-report-validator.js`
- `README.md`, `docs/commands/sai-explore.md`, `docs/doctor.md`, `docs/models.md`, `docs/tool-capabilities.md`
- the matrix, install, doctor, projection, telemetry, plan-family, and report-validator tests under `test/`

No plan worker, budget agent, standalone `/sai-plan` behavior, or Direct Build route changes.

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

Measured baseline (coordinator, onira-hub-front, 2026-11-23 to 2026-11-29): context at route entry 202k–244k tokens, at close 354k–445k, 156–255 plan-phase requests. The same clean-context problem applies to the Direct Build route, which also runs in the explore session; it is left for a later change.

The user declared that the issue has no drift from the current code without validating it.

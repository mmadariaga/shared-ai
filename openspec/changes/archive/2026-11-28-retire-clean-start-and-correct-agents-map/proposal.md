> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The uncommitted rewrite of `AGENTS.md` claimed that commands make local commits and never push, which contradicts the publication gates of `/sai-archive`, `/sai-plan`, `/sai-build`, the `/sai-explore` Direct Build route, and `/to-pr`. The rewrite also dropped the clean-start line that 40 wrappers still carried, 13 normative specs asserted, and seven tests enforced, so removing one paragraph would have left the repository enforcing a rule the map no longer states.

## What Changes

- The 40 `sai-*` wrappers under `commands/claude/` and `commands/opencode/` lose exactly the clean-start line. Their frontmatter, fetch-skill load, capability-profile line, card fetch, and invocation envelope stay unchanged. **BREAKING** for the wrapper body contract: the line is no longer part of the wrapper shape.
- The four conversation-preserving wrappers (`to-pr`, `to-backlog`, `from-backlog`, `from-next-backlog-item`) stay byte-identical, and the concept of an exempt wrapper disappears from documentation and tests.
- `AGENTS.md` becomes a short orientation map: useful commands, architecture, repository structure, documentation map, non-negotiables, change guidance, and installation. Its "Local only" bullet becomes the gated-publication rule, the Isolation bullet and the clean-start mention are removed, and the architecture diagram no longer says "(never a push)".
- `docs/doctor.md` documents the routed workers and the three Generic Agents as managed agent files, states that the opencode configuration merge is permission-only and excludes that configuration from uninstall, adds the GitHub Copilot upgrade note, and points implementation internals at `sai/policies/worker-report-transport.md` and `sai/policies/stage-machine.md` instead of the removed `AGENTS.md` section.
- `docs/commands/sai-plan.md` scopes its "Nothing is pushed." sentence to the plan segments and states that the run publishes only with the `yes` answer.
- `sai/commands/commit/coordinator.md` and `sai/commands/commit/instructions.md` scope AI-attribution authorization to a request made during the invocation; `sai/commands/explore/steps/common.md` scopes an agreed source to a list confirmed during the current invocation.
- Eighteen tests are corrected at their source: the assertions that required the clean-start line or quoted its `AGENTS.md` exemption are removed, the fixed production hash of the opencode agent and wrapper projection is updated, and the documentation checks that read `AGENTS.md` are re-pointed to the cards and docs that own the checked content.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `command-wrapper-body`: the wrapper body is exactly the three directives and the invocation envelope, with no clean-start preamble.
- `thin-wrappers`: the shared thin wrapper template no longer carries a clean-start line.
- `coordinator-protocol-single-source`: coordinator STOP literals stay byte-identical; wrapper-based clean-session enforcement is retired, and no card carries an Isolation Mode block.
- `design-phase-navigation`: same-chat carryover is no longer addressed by a wrapper line; command self-sufficiency is a property of each card.
- `legacy-orchestration-retirement`: utility wrappers enter their card directly without a clean-start line.
- `to-backlog-harness-installation`: the backlog wrappers retain the current conversation and no longer reference a clean-start boot.
- `routed-archive-command`: archive wrappers fetch the harness skill and the coordinator without the line.
- `routed-backfill-command`: backfill wrappers fetch the harness skill and the coordinator without the line.
- `routed-commit-command`: commit wrappers fetch the harness skill and the coordinator without the line.
- `sai-build-registration`: build wrappers carry the fetch-skill line, the capability-profile line, and the coordinator fetch only.
- `implement-new-installation`: implement and build wrappers carry no clean-start preamble.
- `worktree-command-distribution`: the worktree body carries no Isolation Mode block and assumes no clean-session wrapper line.
- `sai-backfill-completion-handoff`: the handoff relies on the change artifacts the next command reads, not on an isolation discipline.

## Impact

Modified files:

- `AGENTS.md`
- `commands/claude/sai-1-spec.md`, `commands/claude/sai-2-design.md`, `commands/claude/sai-3-implement.md`, `commands/claude/sai-4-review.md`, `commands/claude/sai-5-security.md`, `commands/claude/sai-6-performance.md`, `commands/claude/sai-7-accessibility.md`, `commands/claude/sai-archive.md`, `commands/claude/sai-backfill.md`, `commands/claude/sai-build.md`, `commands/claude/sai-commit.md`, `commands/claude/sai-deep-review.md`, `commands/claude/sai-direct-build.md`, `commands/claude/sai-explore.md`, `commands/claude/sai-merge.md`, `commands/claude/sai-plan.md`, `commands/claude/sai-retire-docs.md`, `commands/claude/sai-retrospective.md`, `commands/claude/sai-status.md`, `commands/claude/sai-worktree.md`
- `commands/opencode/sai-1-spec.md`, `commands/opencode/sai-2-design.md`, `commands/opencode/sai-3-implement.md`, `commands/opencode/sai-4-review.md`, `commands/opencode/sai-5-security.md`, `commands/opencode/sai-6-performance.md`, `commands/opencode/sai-7-accessibility.md`, `commands/opencode/sai-archive.md`, `commands/opencode/sai-backfill.md`, `commands/opencode/sai-build.md`, `commands/opencode/sai-commit.md`, `commands/opencode/sai-deep-review.md`, `commands/opencode/sai-direct-build.md`, `commands/opencode/sai-explore.md`, `commands/opencode/sai-merge.md`, `commands/opencode/sai-plan.md`, `commands/opencode/sai-retire-docs.md`, `commands/opencode/sai-retrospective.md`, `commands/opencode/sai-status.md`, `commands/opencode/sai-worktree.md`
- `docs/commands/sai-plan.md`, `docs/doctor.md`
- `sai/commands/commit/coordinator.md`, `sai/commands/commit/instructions.md`, `sai/commands/explore/steps/common.md`
- `test/archive-backfill-goal-driven.test.js`, `test/build-publication.test.js`, `test/cache-warmer.test.js`, `test/claude-default-preset-alignment.test.js`, `test/command-launcher-card.test.js`, `test/commit-goal-driven.test.js`, `test/design-coordinator-worker.test.js`, `test/direct-build-goal-driven.test.js`, `test/explore-step-reachability.test.js`, `test/from-backlog.test.js`, `test/implementation-harness-bindings-step-3.test.js`, `test/merge-final-tree-review.test.js`, `test/merge-goal-driven.test.js`, `test/merge-pre-launch-simulation.test.js`, `test/no-commit-guard-tool.test.js`, `test/plan-family.test.js`, `test/spec-coordinator-worker.test.js`, `test/to-backlog.test.js`

Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

The working tree already holds the `AGENTS.md` orientation rewrite, the `docs/doctor.md` additions, and the 12 re-pointed tests. This change describes their target state and adds the corrections; it does not rewrite them.

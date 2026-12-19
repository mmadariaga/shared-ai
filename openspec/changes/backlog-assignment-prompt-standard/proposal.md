> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

The shared backlog implementation start policy had two loaders: `/sai-plan`, which loaded it after a `Yes` answer and used only a few lines while overriding its failure rule, and the Direct Build overlay of `/sai-explore`, which loaded the rest. The policy still carried a legacy provenance list, a child-selection question, `lookup-slice` recovery, branch rules, a per-issue advance approval no caller produced, and provider acceptance rules the tools already enforce. Applying a held assignment answer was a prose compare-then-call sequence whose verification repeated the one `assign` already ran, and retrying after `uncertain` made the model copy four fields by hand. Replacing an assignee took two questions, and the set-level rule offered "skip" where the step offered "stop".

## What Changes

- **Assignment tool.** A new `to-backlog.js apply-assignment` verb is implemented once in `sai/tools/backlog-apply-assignment.js` over each provider's existing `inspect-assignment`, `propose-assignment`, `assign`, and `verify-assignment` verbs and is exposed in the GitHub, GitLab, and Azure DevOps operation maps and in every provider registry entry's `capabilities`. It accepts the closed request `{provider, reference, answer, expected_actor?, expected_assignees, verify_only?}`, validates every field before any provider call, and returns `{status, outcome: started|ask|uncertain|rejected, verified, reason, issue, actor, assignees, parent}`. Normal apply rechecks the issue, actor and assignee set. Matching mutations use `assign`'s verification; matching keeps and sole-self no-ops verify read-only. A mismatch returns `ask` without writing, except that `assign` accepts the approved actor already alone. Initial inspection failure, a change caught by `assign` before writing or a refusal proving no change returns `rejected`. A transport error, timeout or server error during the write or an unverified write returns `uncertain`; retry inspects with `verify_only` and never replays the write.
- **Inspection rows and help.** Every `inspect-assignment-set` issue row carries `provider` (the resolved registry id, or `null` when no single provider matches), and the operation help documents it. The `to-backlog.js` help documents `apply-assignment`'s required and optional fields, its outcome values, and an accepted example, and the tool-usage inventory lists the operation.
- **Prompts.** The new conditional explore step `sai/commands/explore/steps/backlog-assignment.md` replaces the deleted `sai/policies/backlog-implementation-start.md`, which retires through a `managedHashes` manifest entry for both harnesses. `sai/commands/explore/direct-build-explore.md` fetches the step conditionally at Step 1, and `sai/commands/explore/steps/route-selector.md` cites its `## Set-level answer` section. `sai/commands/plan/issue-import.md` ¶ Assignment calls `apply-assignment` directly, keeps any failure to one line while planning continues, and loads no assignment policy. The step resolves only the slice's exported document through `inspect-assignment-set`, asks one Keep / Replace with {actor} / Skip / Stop or Assign {actor} / Skip / Stop question when the context changed, retries after `uncertain` only with `verify_only: true`, and never assigns a parent.
- **Docs, records, and tests.** `docs/backlog.md` describes the single assignment question and Skip. The flow diagrams replace the shared page with subsection 2.1 of `docs/internal/flow-diagrams/coordinators/explore-direct-build.md`, update the affected command, coordinator, and skill pages, and update the helper registrations. ADR 0337 (Plan owns its apply; the contract is an explore step), ADR 0338 (`apply-assignment` and the set-level answer), and ADR 0339 (one question on a changed context) are added with their index entries. Tests cover the closed request and help drift, per-provider match/ask/keep/replace/verify-only/uncertain/rejected/parent behavior, the `provider` row field, provider parity and projection, conditional directives, the load cap, and the updated command and fetch helpers.

## Capabilities

### New Capabilities

- None

### Modified Capabilities

- backlog-implementation-assignment: Direct Build slice assignment runs the explore step and applies the held set-level answer through `apply-assignment`, with one question on a changed context and a read-only retry.
- backlog-slice-lifecycle: assignment authorization and verification go through the single matching tool verb, and a mismatch asks again before any write.
- plan-issue-url-entry: `/sai-plan` applies an approved assignment through `apply-assignment` and loads no assignment policy.
- explore-pipeline-selector: the Direct Build automatic chain completes the explore assignment step for each slice.
- explore-route-close: the round's assignment question points at the explore step's Set-level answer section.
- to-backlog-operation-inputs: `to-backlog.js` help documents `apply-assignment` and its accepted example.

## Impact

- `docs/adr/0000-INDEX.md`
- `docs/adr/0337-plan-owns-its-assignment-apply-and-assignment-start-is-an-explore-step.md`
- `docs/adr/0338-apply-assignment-matches-and-applies-a-held-answer.md`
- `docs/adr/0339-one-assignment-question-on-a-changed-context.md`
- `docs/backlog.md`
- `docs/internal/flow-diagrams/README.md`
- `docs/internal/flow-diagrams/commands/sai-direct-build.md`
- `docs/internal/flow-diagrams/commands/sai-explore.md`
- `docs/internal/flow-diagrams/commands/sai-plan.md`
- `docs/internal/flow-diagrams/coordinators/explore-direct-build.md`
- `docs/internal/flow-diagrams/coordinators/sai-plan.md`
- `docs/internal/flow-diagrams/shared/backlog-implementation-start.md`
- `docs/internal/flow-diagrams/skills/from-backlog.md`
- `docs/internal/flow-diagrams/skills/safe-operations.md`
- `docs/internal/flow-diagrams/skills/to-backlog.md`
- `openspec/changes/archive/2026-12-18-backlog-assignment-prompt-standard/proposal.md`
- `openspec/specs/backlog-implementation-assignment/spec.md`
- `openspec/specs/backlog-slice-lifecycle/spec.md`
- `openspec/specs/explore-pipeline-selector/spec.md`
- `openspec/specs/explore-route-close/spec.md`
- `openspec/specs/plan-issue-url-entry/spec.md`
- `openspec/specs/to-backlog-operation-inputs/spec.md`
- `sai/commands/explore/direct-build-explore.md`
- `sai/commands/explore/steps/backlog-assignment.md`
- `sai/commands/explore/steps/route-selector.md`
- `sai/commands/plan/issue-import.md`
- `sai/install-manifest.json`
- `sai/policies/backlog-implementation-start.md`
- `sai/tools/backlog-apply-assignment.js`
- `sai/tools/backlog-provider-assignment.js`
- `sai/tools/to-backlog-github.js`
- `sai/tools/to-backlog.js`
- `skills/universal/to-backlog/providers/registry.json`
- `test/apply-assignment.test.js`
- `test/backlog-slice-provider-parity.test.js`
- `test/build-load-cap.test.js`
- `test/direct-build-command.test.js`
- `test/fetch-tool.test.js`
- `test/github-backlog-slice-lifecycle.test.js`
- `test/helpers/flow-diagrams.js`
- `test/to-backlog-assignment-set.test.js`
- `test/tool-usage.test.js`
Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

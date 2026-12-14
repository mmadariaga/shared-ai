> **⚠ POST-HOC RECORD** — This proposal records the implemented decisions from section 3 (Run and close) of the `/sai-plan` walk. Sections 1 and 2 landed separately.

## Why

The Plan coordinator repeated segment briefs, Git and cleanup mechanics. Its validation instructions repeated producer checks without a contract for evidence or freshness, and the expert used two checkpoints and overlapping feedback rounds. The closing output repeated segment reports and preselected an option for a future Build run.

## What Changes

**Approved behavior changes**

- Spec and Design validate their work; plan RED provides evidence of the test outcomes and coverage. The coordinator verifies evidence and independently executes checks that cannot reliably be verified. Design validates the integrated result after any write-back under `no`; otherwise the expert owns final validation.
- Plan RED finishes with Design; Design stays only until its final proof or expert-related work is done. Both segments still run on a new invocation. RED is conditional on scenarios and compaction resumes pending work.
- Expert-enabled Plan uses one optional checkpoint and a single Design contrast, with one reply on objections and a separate verification correction budget. With `ask`, the user chooses keep or revert after verification even when Design agreed. A revert is verified again.
- The Plan Git helper enforces eligible paths and temporary commit ownership. Verified runs commit directly when no temporary history exists. Verification failure prevents a final plan commit and publication.
- Plan reports once, with a bare `/sai-build {name}` hint only on success. `plan-close` handles run closure and owned resource cleanup, including independent issue import release.

**Prompt pruning**

- Plan keeps ordering and Start answers; segments own briefs and artifact checks. Unfiltered feedback, validated document input and verified research hand-over stay in the same session.
- Shared expert policy remains shared. Plan-specific contrast, verification, reconciliation and Git live in Plan's stage.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plan-command`, `plan-terminal-close`, `plan-segment-cycle`, and `plan-spec-design-segments`: transition, verification, report and close.
- `plan-whole-plan-expert`: expert scope, contrast, verified reconciliation and local Git.
- `plan-issue-url-entry`: import ownership and release.

## Impact

- Plan, Spec, Design, plan RED and expert cards; state and validation tooling installed for Claude Code and opencode.
- User guidance, flow diagrams, focused CLI and transport tests, and ADRs 0285–0286.

No design or task artifacts were generated for this post-hoc record.

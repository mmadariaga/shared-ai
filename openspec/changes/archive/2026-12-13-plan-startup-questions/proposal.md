> **⚠ POST-HOC RECORD** — This proposal records the implemented decisions from section 2 (Questions before the first worker) of the `/sai-plan` walk. Section 1 landed separately and section 3 is out of scope.

## Why

Opening Plan required the coordinator to combine state transitions, private directories and a Git base in prose. An interrupted run could be retired from an unfamiliar root or left pointing at a directory lost during opening. Start-up questions also repeated their triggers and common publication and expert answer rules.

## What Changes

**Approved behavior changes**

- `sai-state plan-open` opens or recovers one Plan session on either harness. It retains the original base, records and answers on recovery in its owning Git worktree, replaces a missing report directory, and treats missing research as nonfatal. An unsafe opening, including a legacy run without worktree evidence, stops before dispatch and preserves active state. A fresh required-report failure closes the started run before cleaning its new directory. There is no abandonment question or manual opening route. See ADR 0283.
- A fresh URL-origin run, including URL plus feedback, offers two independent choices. Successful branch creation writes its verified `sha` to `base.txt`. Assignment asks one contextual yes/no question naming the issue, actor, and current assignees; yes authorizes the displayed assignment or replacement, and no leaves responsibility untouched. Identity and assignee conflicts still require fresh approval.
- Plan and Build follow one publication-answer policy, retaining separate validation, recording, and operation scope. A held answer cannot authorize a different target; preauthorized local commits are independent. See ADR 0284.

**Prompt pruning**

- Plan alone opens and closes its session; Spec and Design use segment events and step resets within it. The cycle describes only the agent decisions needed for compaction, replacement and pending escalation. Opening mechanics and the original Git base are tool-owned.
- Plan owns the URL start-up trigger. Plan and Build defer shared expert answer rules to `expert.md`.

## Capabilities

### New Capabilities

- `publication-answer`: common resolution and exact-target authorization for Plan and Build.

### Modified Capabilities

- `plan-segment-cycle`, `plan-spec-design-segments`, `plan-command`: opening, ownership, recovery and answer timing.
- `plan-issue-url-entry`: branch base and contextual issue assignment.
- `build-publication`: shared choice resolution with Build-specific ready/draft scope.

## Impact

- `bin/sai-state.js`, `sai-state/plan-open.js`, and the existing transfer and publication tools, installed for both harnesses.
- Plan, Spec, Design and Build cards, the common publication policy, and the `new-change-branch` skill result.
- User documentation, OpenSpec contracts, flow diagrams and focused CLI tests.

No design or task artifacts were generated for this post-hoc record.

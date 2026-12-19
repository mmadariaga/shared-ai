> **⚠ POST-HOC RECORD** — This proposal was backfilled after implementation against a user-supplied statement of intent. It describes a decision already made, not one being proposed.

## Why

`/sai-explore` previously asked its two post-crystallization configuration batches at different moments: the shared batch first, then backlog resolution, publication, and branch preparation, and only then the Direct Build batch. That split the user's attention across separate moments and interrupted the flow after the first answers; branch-name preparation also depended on the issue number created by publication, so the Direct Build batch waited for publication even though its branch and base questions could be asked earlier with a placeholder for the pending number.

This change asks both batches consecutively after the crystallized documents and the expert checkpoint, before backlog publication and branch preparation, so the normal path continues without further human attention. It keeps the existing behavior outside that normal path: the expert checkpoint timing and its Start question, the `publication.autoApprove` and `pr.publishAfterRun` settings semantics, real PR/MR creation in `to-pr.js`, and the interactions for non-auto-approved publication approval, branch-name conflicts, occupied branches, ambiguous answers, and publication or branch-creation failures remain unchanged.

Accepted trade-offs: the branch name shown in the base and publication questions can differ from the final branch name in the `<id>` placeholder until publication supplies the real issue number; preparing candidate bases before the Direct Build batch may run the base lookup earlier than before; and non-normal-path cases can still interrupt after the two batches.

## What Changes

- `/sai-explore` asks the Direct Build batch (branch, PR/MR publication, base, and continuation) immediately after the shared batch when the route answer is `Direct build` and the backlog answer is valid and not `publish-stop`, before resolving or publishing the backlog and before resolving the branch name. `Plan`, `Parar`, and `publish-stop` do not open that batch.
- After both batches, the normal path resolves the backlog disposition (approval when applicable, publication, and origin transport), resolves the real branch name, creates the branch, emits `route-choice`, and starts the route without another question. A `Stay` that leads to `Direct build` reuses the settled backlog disposition and identities without publishing twice.
- Candidate bases are prepared before the Direct Build batch without a resolved branch name; the base question uses the display name from `preview` and preserves the prepared bases, free text, and `More` pagination.
- `new-change-branch` adds a display-only `preview` operation that formats a branch name for a pending `<id>` placeholder, a known identifier, or no identifier without Git validation or branch-existence lookup. `name` and `create` keep validating and creating real branches and reject the `<id>` placeholder before any Git action.
- Displayed branch names in the Direct Build batch use the display-only `<id>` placeholder while publication will create the issue number; after publication the real number replaces the placeholder without another question. Known issue ids and no-id cases show the final name. The publication question names the current branch for `No` or `none`, and passes the quoted preview as one `--pending-branch` argument otherwise; only `yes` or `no` is stored for PR/MR publication.
- Documentation, flow diagrams, and tests are updated for the new order and placeholder behavior: `README.md`, `docs/backlog-commands.md`, `docs/commands/new-change-branch.md`, `docs/commands/sai-explore.md`, the `docs/internal/flow-diagrams/` pages, `sai/commands/explore/instructions.md`, `sai/commands/explore/steps/route-selector.md`, `sai/policies/backlog-origin-transport.md`, `sai/tools/new-change-branch.js`, `skills/universal/new-change-branch/SKILL.md`, and the six affected test files.

## Capabilities

### New Capabilities

- single-attention-window-explore: `/sai-explore` asks the shared and Direct Build batches consecutively before backlog publication and continues the normal path without more questions.
- placeholder-branch-naming: The Direct Build batch shows a display-only `<id>` placeholder in branch names until publication supplies the real issue number.

### Modified Capabilities

- None

## Impact

- `README.md`
- `docs/backlog-commands.md`
- `docs/commands/new-change-branch.md`
- `docs/commands/sai-explore.md`
- `docs/internal/flow-diagrams/commands/sai-explore.md`
- `docs/internal/flow-diagrams/skills/new-change-branch.md`
- `docs/internal/flow-diagrams/skills/to-pr.md`
- `sai/commands/explore/instructions.md`
- `sai/commands/explore/steps/route-selector.md`
- `sai/policies/backlog-origin-transport.md`
- `sai/tools/new-change-branch.js`
- `skills/universal/new-change-branch/SKILL.md`
- `test/change-document-publication.test.js`
- `test/explore-expert-review-question.test.js`
- `test/github-backlog-slice-lifecycle.test.js`
- `test/new-change-branch.test.js`
- `test/to-pr-target.test.js`
- `test/tool-usage.test.js`
Out of scope: design.md, tasks.md, implementation.md — not generated by /sai-backfill

## Request Additional Notes

The expert checkpoint still runs before the shared batch; the change intentionally leaves its timing, Start question, and all non-normal-path failure/approval behavior as today. A later change could also move those interactions into the attention window if desired.

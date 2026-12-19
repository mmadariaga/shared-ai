# ADR 0342: Ask both explore question batches before backlog publication

## Status

Accepted.

## Context

`/sai-explore` asked its two post-crystallization question batches at different moments: the shared batch (backlog, assignment, and route), then backlog approval and publication, origin transport, branch-name preparation, and then the Direct Build batch. The split divided the user's attention across separate moments and interrupted the flow after the first answers. Branch-name preparation also depended on the issue number created by publication, so the Direct Build batch's branch, PR/MR publication, base, and continuation questions waited for publication even though they could be asked earlier with a placeholder for the pending issue number.

## Decision

The shared batch and the Direct Build batch are asked consecutively after the crystallized documents and the expert checkpoint, before backlog publication and branch-name resolution. When the route is `Direct build` and the backlog answer is valid and not `publish-stop`, `sai/commands/explore/steps/route-selector.md` asks the Direct Build batch immediately after the shared batch; for `Plan`, `Parar`, `publish-stop`, or a pending shared-batch answer it does not open. After both batches are answered, the normal path resolves the backlog disposition (approval when applicable, publication, and origin transport), resolves the real branch name, creates the branch, emits `route-choice`, and starts the route without another question. `sai/commands/explore/instructions.md` and `sai/policies/backlog-origin-transport.md` no longer require publication before the branch questions.

`sai/tools/new-change-branch.js` and `skills/universal/new-change-branch/SKILL.md` add a display-only `preview` operation that reuses the existing branch-name formatting without Git validation or branch-existence lookup. It distinguishes a pending identifier (`<id>`), a known identifier preserved exactly, and no identifier (which omits the identifier and its separator). `route-selector.md` prepares candidate bases before the Direct Build batch and derives the displayed branch name with `preview`, passing the literal `<id>` when publication will supply the issue number, including a slice set whose identity does not exist yet. For `No` or `none`, it omits the base and all new-name operations and targets the current branch with `to-pr.js target`; otherwise it passes the preview as one quoted `--pending-branch` argument.

The literal `<id>` is reserved for display. It stays out of stored branch names and out of PR/MR creation: `name` and `create` reject the placeholder before any Git action, because Git ref validation alone permits angle brackets. Once the backlog disposition is settled, `new-change-branch` `name` resolves the real branch name with the actual identity (created issue, linked issue, principal, or slice) without re-asking. A cancelled publication approval continues with the surviving linked identity or no id; an unsuccessful publication retains its existing recovery. Real PR/MR creation keeps using the current Git branch, and `to-pr.js` is unchanged.

## Alternatives Considered

- Keep the Direct Build batch after backlog publication: rejected because it splits the user's attention across two moments and delays the questions behind publication work.
- Resolve the branch name without the new issue number before publication: rejected in favor of the placeholder so the final name still uses the created issue identity.
- Compute the placeholder text in Explore instead of `new-change-branch`: rejected because it duplicates naming normalization and formatting outside the skill that owns them.
- Ask for human approval of the substituted final name after publication: rejected because the normal path must continue without further human attention.
- Include non-auto-approved publication approval, conflicts, and failures in the two batches: rejected; the agreed scope covers only the normal path.

## Consequences

The branch name shown in the base and publication questions can differ from the final branch name in the `<id>` placeholder until publication supplies the real issue number. Candidate bases may be prepared earlier than before, while branch-name resolution still waits for publication. The two batches become consecutive before publication; non-normal-path cases such as non-auto-approved publication approval, branch-name conflicts or occupied branches, ambiguous answers, and publication or branch-creation failures may still ask for attention outside them, and the expert checkpoint keeps its earlier timing.

## Provenance

Change `centralize-explore-question-batches`, decisions "Ask the two batches consecutively after the crystallized documents and expert checkpoint, before backlog publication and branch-name resolution, to concentrate the user's attention and allow the normal path to run without more questions", "Use a display-only `<id>` placeholder produced by a `new-change-branch` preview operation so the base and publication questions can be asked before publication without duplicating naming rules or turning the placeholder into a real branch name", and "Keep the placeholder out of stored branch names and PR/MR creation: reserve `<id>` for question text and resolve the real branch name after publication".

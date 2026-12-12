> **⚠ POST-HOC RECORD** — This proposal was written after implementation, from the pruning decisions taken while walking the `/sai-explore` route-selection diagram (section 5). It describes decisions already made, not ones being proposed.

## Why

Route selection loaded 86.9k characters on every route. `steps/route-selector.md` (74.6k) restated the `explore-slice@1` machine, `question-rounds.md`, the `to-backlog` and `new-change-branch` caller contracts, and `sai/policies/expert.md`, and it mirrored the machine in conversation variables that a context compaction loses. The walk logged three findings:

- **F1 (contradiction).** `expert.md` said a cancelled or dismissed question and a failed report at Explore's document checkpoint count as `no`; the route selector repeated the question and offered retry or decline. The later spec `expert-checkpoint-gate` backed the route selector.
- **F2 (write-only flag).** `route_choice_reply_pending` was set and cleared in four places and read by none; the machine's `waiting` stage and `ROUTE_CHOICE_REQUIRED` already gate the route.
- **F3 (stale).** "A `recordedList` replaces `set`" described a list the document emit now derives.

Two user reports shaped the tool changes. A typo fix in a stored document reopened the route and asked to republish, because `change-document.js compare` compared field text exactly. The sole-self-assignee omission of the assignment question failed about half the time. An investigation over the 15 latest local sessions that ran `inspect-assignment` (opencode none) found the failures in the prose procedure, not in the adapters: one question asked with no inspection at all, one inspection with a malformed input retried, one two-document set where only one of the two issues was inspected, and one correct omission.

## What Changes

- **`explore-slice@1`** owns the set's route state (ADR 0277). The `run` view gains `set`, `active`, `withheld`, `continuation`, and `route_requested`; new intents `publication-withhold`, `continuation`, and `route-request`; the archive `complete` returns `continuation: auto_continue | route_choice | set_complete`, and `auto-continue` is accepted only after `auto_continue`. The conversation copies (`last_crystallization_set`, `completed_changes`, `active_change`, `pending_slices`, `route_choice_reply_pending`, `publication_withheld`, the conversation `branch_strategy`, and the continuation variables) are gone; only `slice_branches` stays in conversation. `steps/slice.md` and `steps/pipeline-selector.md` are retired (installer retirements with every historical hash), and the machine's fallback pointer is the route selector.
- **Hybrid typographic comparison** (ADR 0278). `change-document.js compare` returns word-level hunks with a `comparison_hash`; the agent judges each hunk `typographic` or `content` in a change verdicts file the tool validates. `sai-state emit --amend` takes `--change-verdicts-file` and answers `AMEND_CHANGE_VERDICTS_REQUIRED` with the hunks. The new `compare-set` decides the backlog omission against the published state.
- **New tool commands.** `to-backlog.js inspect-assignment-set` inspects every linked issue of the stored documents in one mandatory call and returns the assignment question's `form` (`concrete | intent | omit-keep`); `change-document.js plan-handoff` prints the Plan hand-off block; `to-pr.js target` names the branch and remote of the publication question in `/sai-explore`, `/sai-plan`, and `/sai-build`.
- **`sai/policies/expert.md`** keeps the shared core (ADR 0279): § The answer, § Worker pass, § The worker, § Closing report. The plan, build, deep-review, and Direct Build rules move into their cards; Explore's document checkpoint moves into the new on-demand `steps/expert-checkpoint.md`; the snapshot and revert branches are deleted. Explore's checkpoint never treats a cancel or a failed report as `no` (F1).
- **`steps/route-selector.md`** (74.6k → 28.2k) opens with its objective and completion criterion, keeps only what no other source states, and closes with an output contract. One § Terminal close serves Publish and stop, the Plan hand-off, and Route start (Publish and stop now also closes the helper directory). The branch-base preparation no longer depends on an answer the batch has not collected yet. The route selector is the single emitter of `direct-build`.
- **`stage-machine-documents.md` § Document amend procedure** is the one amend procedure of the expert checkpoint, the single-slice correction, and the origin transport.
- **Pending Direct Build execution** moves to `direct-build-resume.md` § Pending execution, loaded only for a parked slice.
- **Callers**: `instructions.md` (stale § Optional pre-route actions anchor, index), `crystallization-protocol.md`, `pipeline-direct-build.md`, `direct-build-coordinator.md`, `direct-build/coordinator.md`, `backlog-origin-transport.md`, `plan/coordinator.md`, `build/coordinator.md`, `build/expert-checkpoint.md`, `deep-review/coordinator.md`, `direct-build-expert.md`.

## User-visible differences

- A typographic correction of a stored document (spacing, case, punctuation, accents, spelling of the same word) neither reopens a route nor asks to republish.
- The assignment question is left out reliably when you are the only assignee of every linked issue.
- A publication answer withheld after a skipped branch creation survives a context compaction, so an earlier `yes` can no longer push the current branch.
- A Direct Build continuation answer or route request survives a context compaction.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `explore-slice-machine`, `explore-route-close`, `explore-pre-route-actions`, `explore-publication`, `explore-pipeline-selector`, `explore-pipeline-supervision`, `explore-route-choice`, `expert-answer`, `single-slice-amendment`, `block-file-delivery`, `ready-to-propose-detection`, `plan-handoff`, and the other specs whose statements the change made false (see the spec diff).

## Impact

- `sai-state/machines/explore-slice.js`, `bin/sai-state.js`, `sai/tools/{change-document,to-backlog,to-pr,issue-import}.js`, `sai/install-manifest.json`.
- `sai/commands/explore/steps/{route-selector,expert-checkpoint,crystallization-protocol,pipeline-direct-build}.md`, `sai/commands/explore/{instructions,direct-build-resume,direct-build-coordinator,direct-build-expert}.md`, `sai/commands/{plan,build,deep-review,direct-build}/…`, `sai/policies/{expert,stage-machine-documents,backlog-origin-transport}.md`.
- `docs/commands/sai-explore.md`; ADRs 0277–0279; `docs/internal/flow-diagrams/commands/sai-explore.md`, the skill caller tables, and regenerated flow diagrams; tests.

## Follow-ups (later walks)

- Section 7: the `pipeline-direct-build.md` route projection mirrors the machine `stage`.
- Sections 3 and 4: the drift check that feeds the linked-issue backlog rule may have the same exact-text sensitivity as the old comparison.

Out of scope: design.md, tasks.md, implementation.md — not generated for a post-hoc record.

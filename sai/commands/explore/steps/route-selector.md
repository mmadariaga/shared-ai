# Crystallization route choice (sai-explore only)

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Take the crystallized set to exactly one ending: the Plan hand-off, the Direct Build hand-off, the Publish and stop close, or `Parar` and its leave selector. Explore starts no route and runs no worker: a hand-off prints one command for a new chat, and that command asks its own branch, assignment, and publication questions. Nothing is published without an explicit answer, because publication reaches a shared system. The order is the expert checkpoint, then the backlog question, then the route question; the publication approval gate and the leave selector are separate interactions. Done when a hand-off printed, a terminal close printed its output, or the leave selector resolved.

Fetch `@sai/policies/stage-machine-documents.md` for the block export, § Document amend procedure, and the document-emit delivery.
Resolve every `<…-path>` tool placeholder below (`sai-state.js`, `change-document.js`, `to-backlog.js`) per `@sai/policies/tool-resolution.md`.

**Machine state.** `explore-slice@1` owns the inventory: read it from the `run` view of its latest response (`run.set`, `run.pending`), and read its rejections and their meaning in `node <sai-state-path> --help explore-slice@1`. After a compaction, `--set intent=status` with no value returns the view and records nothing. Every slice-dependent step below acts on the first name of `run.pending`; never run `openspec list --json`, enumerate changes on disk, or re-sort names. No route runs in Explore, so every slice stays pending and no answer marks one.

**Fresh picker.** Every route question is a fresh picker; never reuse an earlier picker answer after a re-lock. The new set's checkpoint and questions run after a re-crystallization.

## Expert checkpoint

While the current set's checkpoint is pending, Fetch? `@sai/commands/explore/steps/expert-checkpoint.md` and complete it before anything below. It runs once per crystallized set, after the documents print, on every route.

## Backlog question

**Write scope.** Besides rule 1 of `instructions.md`, this file runs one exception and writes nothing else: `to-backlog` publication after its approval, with private temporary files outside the repository.

**Once per set.** Answers live in conversation state, scoped to the current set, and a new crystallization resets them (the published state excepted). A picker retry, a hand-off, or a later question repeats no completed action and re-asks no answered question.

**Settled decisions notice.** When the context settled the backlog decision, print one line in the user's language before the question resolves, naming it so the user can correct it: `Backlog: skip (unchanged from the linked issue)` under the linked-issue rule, `Backlog: skip (unchanged since the last publication)` under the published-state rule. An explicit request to publish, made before the route answer, discards that recorded answer and presents its question.

**Question.** “Would you like to create or update a backlog item for this crystallized proposal?” Keep the word `backlog` in the question and option descriptions in every language. Options in this order, localized, with stable values: **Publish and continue with implementation** (`publish-continue`), **Publish and stop** (`publish-stop`), **Do not publish and continue with implementation** (`skip-continue`). The two publish options create or update the backlog; one `Publish` meaning covers both, because `to-backlog` resolves creation versus update. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), in the user's language, with short context naming the crystallized work.

**Omitted when the context settles it**, recording `skip-continue` without preparing or publishing anything:
- **Published state.** When one exists, it alone decides. Run `change-document.js compare-set --published-file <published state> --document-file <export> ...` over fresh exports of `run.set` in order; on `verdicts_required`, judge each returned hunk into a change verdicts file per its `--help` and run it again with `--change-verdicts-file`. Omit only on `unchanged`; `content` and `membership` present the question.
- **Linked-issue rule.** Without a published state, omit only when every document has a linked issue, every section is agreed with source `issue`, the drift check ended `clean`, and the expert checkpoint applied no amendment with `amend_kind: content`. A section state or drift outcome no longer in context (after a compaction) presents the question. The comparison never reads the remote issue.

**Free-text answer.** It maps to exactly one value by intent: a bare affirmative to `publish-continue`, a request to only publish or only report to `publish-stop`, a plain decline to `skip-continue`; an ambiguous answer is clarified and stays pending. Free text never selects a route.

**After the answer.** Handle `publish-stop` first: run § Publication approval and then § Publish and stop close, even when the publication is cancelled or fails, and show no route question. `publish-continue` runs § Publication approval, its publication, and § Origin transport before the route question, so the hand-off can use the issue URL; `skip-continue` publishes nothing. Cancellation settles the disposition without publication; a failure blocks the route question until the user retries or stops the action.

## Route question

Asked after the backlog answer is resolved and not `publish-stop`. “Which route should start for the first pending change?” Offer exactly these three options in this order, with these fixed labels and localized descriptions:
1. Label `Direct build`. Description: print the `/sai-direct-build` command for a new chat, which implements, updates specs, archives, and makes one final local commit; start no worker. Stable identity: `direct-build`.
2. Label `Plan`. Description: print the `/sai-plan` command for a new chat; start no worker. Stable identity: `plan`.
3. Label `Parar`. Description: stop without choosing a route. Stable identity: `stop`.

**Recommendation.** Append ` (Recommended)` to the label of exactly one of the first two options; that label selects the same route as the label without the suffix. `Parar` is never recommended. Decide it from the crystallized change, first match wins:
1. `Plan` when the change needs new specs and tests, needs careful design, benefits from tests-first implementation, or is large; this includes a bug that needs new specs or tests or that is large.
2. `Direct build` for a bug or a small, clear change without specs.
3. `Plan` when neither description fits.

The stable identities stay out of the picker text and are never accepted as text aliases. Say that choosing a route prints a command and starts no worker and no wait. Only the exact returned fixed label, with or without the ` (Recommended)` suffix, selects a route: a typed route name, a cancelled picker, a free-text answer, or an answer that maps to no single option leaves the question unresolved. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).

## Published state

When publication succeeds for the whole set, retain the ordered `document_file` and `hash` actually used by `to-backlog`, as the published file of `change-document.js compare-set --help`, and the publication correspondence. These refs include every kept amendment and precede any origin write-back, so keep origin-transport exports out of them. A new crystallization keeps it; the next completed publication replaces it. A failed or cancelled latest attempt, a compaction that lost it, or a published file `compare-set` cannot read counts as no published state.

**Origin transport.** After `to-backlog` finishes with a completed publication, Fetch? `@sai/policies/backlog-origin-transport.md` and complete the mode of that publication before any hand-off. A publication with no `issue.url` transports nothing: report it and wait for the user to retry it or stop the action. A transport failure leaves this action pending and blocks the route question; a correspondence kept only in conversation is not completion.

## Publication approval

Runs only for `publish-continue` and `publish-stop`. Prepare through the installed `to-backlog` skill's *Prepare for a caller* (in its `caller.md`), with the exported stored documents of `run.set`, whether the feature was sliced, the originating issue when there is one, and the crystallized context; keep the exact refs with the proposal for the published state. Show the complete proposal before the picker. This gate asks only about backlog publication.

**Publication approval:** the confirm, edit, and cancel question of the prepared proposal, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode). A proposal that reports `auto_approve: true` takes no question: show it in the text, unless the user asked in this conversation to review before publishing. Hand the answer back per the skill's *Act on a supplied answer* (in its `caller.md`). A reply that revises a change document rather than the proposal follows the material-change rule and a fresh checkpoint before publication.

**Skill access.** Missing or denied access to `to-backlog` leaves the action pending: report the blocker and ask whether to retry or skip, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), without substituting its mechanics.

## Publish and stop close

Runs after `to-backlog` finishes, whichever way: published; approval cancelled; ended without complete success after its recovery (`skills/universal/to-backlog/publication-recovery.md`); or skipped through § Skill access. A completed single publication of one stored document first runs its single-document origin transport; a transport left pending is reported and the origin waits for a retry. Then run § Terminal close and print, in the user's language, the actual outcome:

- **Published:** the issue link as `to-backlog` returned it, or the parent and every child for a sliced set.
- **Approval cancelled, or skipped after missing skill access:** no backlog item was published.
- **Recovery ended without complete success:** the result `to-backlog` reported. A sliced set may be partially published, so never claim nothing was published without that report.

Implementing the change needs a new `/sai-explore` invocation, for example one that imports the published issue; a later message in this chat presents no route picker.

## Hand-off

**Direct Build freshness.** Use the first pending slice's own issue only if its imported text or completed publication reflects the latest stored document, including all kept expert amendments. Compare the slice with that source, ignoring origin transport only. If the issue is stale or you cannot establish a match, add `--placeholder` to the command below. Skipping or cancelling publication of amendments leaves the old issue stale even with a matching URL and correspondence.

When the route answer is `Direct build` or `Plan`, emit `{intent: route-choice}` to `explore-slice@1`; a `BLOCKS_STALE` rejection means a stored document may be out of date: amend every stored document or register the set again, and print no hand-off. Then export the first pending slice's stored document after any origin transport and run `node <change-document-path> plan-handoff --document-file <export> --target <sai-direct-build|sai-plan>`, with `sai-direct-build` for `Direct build` and `sai-plan` for `Plan`, `--slice` when `run.set` holds more than one document, and `--correspondence-file <path>` when a publication correspondence exists (per its `--help`). If `plan-handoff` exits non-zero, show its error and print no example. Otherwise print the returned `block` as is, then tell the user in one sentence what to do with it:

- `form: url`: run it in a new chat.
- `form: placeholder`: in a new chat, replace the whole placeholder with the latest complete version of that slice's document shown here, expert amendments included, then run it; the placeholder alone is not valid input.

With more than one slice, add that this is the example for the first slice and that the user repeats it with the next slice after finishing the current one, in a new chat. Explore chains no slice and resumes none.

Then run § Terminal close and end the turn. Never ask the user to return to this chat.

## Leave selector

On `Parar`, open the leave selector of `instructions.md` rule 3 through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode). `Stay` re-presents only the route question; a route chosen then runs § Hand-off with no further question, reusing the settled backlog disposition and identities without publishing twice.

## Selection and route state

**Single-slice amendment.** To correct one slice without re-crystallizing the set, run § Document amend procedure on the corrected document; the next hand-off exports the amended document.

## Terminal close

Dispose every live explorer as `@sai/policies/subagent-coordinator.md` § Dispose says, close the helper report directory with `subagent-reports.js close` once no live helper uses it, and retire the main-session chain as `@sai/policies/cache-warming.md` § Retire at terminal output says.

## Output

- **Hand-off:** the `plan-handoff` block and its sentences, as the last output.
- **Publish and stop:** the outcome lines of § Publish and stop close, as the last output.
- **`Parar`:** the leave selector, then the output of its chosen option.

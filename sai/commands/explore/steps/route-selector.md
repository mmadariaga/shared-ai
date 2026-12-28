# Crystallization route choice (sai-explore only)

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Take the crystallized set to exactly one ending: the Plan hand-off, the Direct Build hand-off, the Publish and stop close, or the Do not publish and stop close. Explore starts no route and runs no worker: a hand-off prints only the chosen route's command, for a new chat. Nothing is published without an explicit answer, because publication reaches a shared system. The order is the expert checkpoint, then the backlog question, then the route question; the publication approval gate is a separate interaction. Done when a hand-off printed or a terminal close printed its output.

Fetch `@sai/policies/stage-machine-documents.md` for the block export, § Document amend procedure, and the document-emit delivery.
Resolve every `<…-path>` tool placeholder below (`sai-state.js`, `change-document.js`, `to-backlog.js`) per `@sai/policies/tool-resolution.md`.

**Machine state.** `explore-slice@1` owns the inventory: read it from the `run` view of its latest response (`run.set`, `run.pending`), and read its rejections and their meaning in `node <sai-state-path> --help explore-slice@1`. After a compaction, `--set intent=status` with no value returns the view and records nothing. Every slice-dependent step below acts on the first name of `run.pending`; never run `openspec list --json`, enumerate changes on disk, or re-sort names. No route runs in Explore, so every slice stays pending and no answer marks one.

**Fresh picker.** Every route question is a fresh picker; never reuse an earlier picker answer after a re-lock. The new set's checkpoint and questions run after a re-crystallization.

## Expert checkpoint

While the current set's checkpoint is pending, Fetch? `@sai/commands/explore/steps/expert-checkpoint.md` and complete it before anything below. It runs once per crystallized set, after the document emit, on every route; its completion prints the documents.

## Backlog question

**Write scope.** Besides rule 1 of `instructions.md`, this file runs one exception and writes nothing else: `to-backlog` publication after its approval, with private temporary files outside the repository.

**Once per set.** Answers live in conversation state, scoped to the current set, and a new crystallization resets them (the published state excepted). A picker retry, a hand-off, or a later question repeats no completed action and re-asks no answered question.

**Question.** “Would you like to create or update a backlog item for this crystallized proposal?” Keep the word `backlog` in the question and option descriptions in every language. Options in this order, localized, with stable values: **Publish and continue with implementation** (`publish-continue`), **Publish and stop** (`publish-stop`), **Do not publish and continue with implementation** (`skip-continue`), **Do not publish and stop** (`skip-stop`). The two publish options create or update the backlog; one `Publish` meaning covers both, because `to-backlog` resolves creation versus update. This question is always shown, so the stop option always exists. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), in the user's language, with short context naming the crystallized work.

**Free-text answer.** It maps to exactly one value by intent: a bare affirmative to `publish-continue`, a request to only publish or only report to `publish-stop`, a decline to publish that asks to continue to `skip-continue`, a request to stop without publishing to `skip-stop`. A plain decline that does not say whether to continue or stop is ambiguous: it is clarified and the question stays pending. Free text never selects a route.

**After the answer.** Handle `publish-stop` first: run § Publication approval and then § Publish and stop close, even when the publication is cancelled or fails, and show no route question. `publish-continue` runs § Publication approval, its publication, and § Origin transport before the route question, so the hand-off can use the issue URL; `skip-continue` publishes nothing. `skip-stop` publishes nothing, shows no route question, and does not open the leave selector: it runs § Terminal close and prints, as the last output, that no backlog item was published and cites no command; a later message in this chat presents no route picker, as after `publish-stop`. Cancellation settles the disposition without publication; a failure blocks the route question until the user retries or stops the action.

## Route question

Asked after the backlog answer is resolved and not `publish-stop` or `skip-stop`. “Which route should start for the first pending change?” Offer exactly these two options in this order, with these fixed labels and localized descriptions:
1. Label `Direct build`. Description: print the `/sai-direct-build` command for a new chat, which implements, updates specs, archives, and makes one final local commit; start no worker. Stable identity: `direct-build`.
2. Label `Plan`. Description: print the `/sai-plan` command for a new chat; start no worker. Stable identity: `plan`.

**Recommendation.** Append ` (Recommended)` to the label of exactly one of the two options; that label selects the same route as the label without the suffix. Decide it from the crystallized change, first match wins:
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

- **Published:** the issue link as `to-backlog` returned it, or the parent and every child for a sliced set. Then, only when the publication is complete with its target URL returned by `to-backlog`, print the two commands for a new chat, with no recommendation mark, through § Command blocks: `/sai-plan` and `/sai-direct-build`, each once, ending in the `(--unattended)` marker. A single proposal, created or updated, uses its own issue URL. A sliced set that is fully published uses the URL returned for the first pending slice in inventory order, and tells the user to repeat the chosen command in a new chat with each next child's own URL after finishing the previous slice. When that URL is unavailable, show the available links and cite no command.
- **Only the origin write-back failed after a complete publication:** print both commands as above, and report the pending write-back.
- **Approval cancelled, or skipped after missing skill access:** no backlog item was published; cite no command.
- **Published without a returned URL:** report the outcome that `to-backlog` returned; cite no command.
- **Recovery ended without complete success, or a sliced set is only partly published:** the result `to-backlog` reported, including any published links; cite no command. A sliced set may be partially published, so never claim nothing was published without that report.

A later message in this chat presents no route picker.

## Hand-off

**Direct Build freshness.** Use the first pending slice's own issue only if its imported text or completed publication reflects the latest stored document, including all kept expert amendments. Compare the slice with that source, ignoring origin transport only. If the issue is stale or you cannot establish a match, add `--placeholder` to the `sai-direct-build` call of § Command blocks. Skipping or cancelling publication of amendments leaves the old issue stale even with a matching URL and correspondence.

When the route answer is `Direct build` or `Plan`, emit `{intent: route-choice}` to `explore-slice@1`; a `BLOCKS_STALE` rejection means a stored document may be out of date: amend every stored document or register the set again, and print no hand-off. Then run § Command blocks for the chosen route's target only.

Then tell the user in one sentence what to do with each block:

- `form: url`: run it in a new chat.
- `form: placeholder`: in a new chat, replace the whole placeholder with the latest complete version of that slice's document shown here, expert amendments included, then run it; the placeholder alone is not valid input.

With more than one slice, add that this is the example for the first slice and that the user repeats it with the next slice after finishing the current one, in a new chat. Explore chains no slice and resumes none.

Then run § Terminal close and end the turn. Never ask the user to return to this chat.

## Command blocks

For § Publish and stop close and § Hand-off, before § Terminal close export the first pending slice's stored document after any origin transport. Run `node <change-document-path> plan-handoff --document-file <export> --target <target>` with that same export, `--slice` when `run.set` holds more than one document and `--correspondence-file <path>` when a publication correspondence exists: for § Publish and stop close, once for each target, `sai-plan` and `sai-direct-build`; for § Hand-off, once for the chosen route's target only. If a call fails, show its error and print no example.

On either route, apply § Hand-off's freshness check only to `sai-direct-build`. A stale issue forces `--placeholder` for Direct Build alone. Run `sai-plan` without `--placeholder`: even for that stale issue, print its URL block if eligible, otherwise its placeholder block.

Print each `block` verbatim, once per target, as its own copyable block; the marker `(--unattended)` is part of it. For `placeholder`, add the replacement instruction of § Hand-off. Say once that the run stays attended as printed, and that removing both parentheses of the marker, which leaves `--unattended` on the first line, makes it unattended. Beside each command state the effect of the unattended run:

- `/sai-plan (--unattended)`: unattended, by default it can push and publish a draft request, subject to Plan's publication overrides and guards.
- `/sai-direct-build (--unattended)`: unattended, by default it can push and publish a request ready for review, subject to Direct Build's publication overrides and guards.

## Selection and route state

**Single-slice amendment.** To correct one slice without re-crystallizing the set, run § Document amend procedure on the corrected document; the next hand-off exports the amended document.

## Terminal close

Dispose every live explorer as `@sai/policies/subagent-coordinator.md` § Dispose says, close the helper report directory with `subagent-reports.js close` once no live helper uses it, and retire the main-session chain as `@sai/policies/cache-warming.md` § Retire at terminal output says.

## Output

- **Hand-off:** the `plan-handoff` blocks of § Command blocks and their sentences, as the last output.
- **Publish and stop:** the outcome lines and, when § Publish and stop close allows them, the two commands, each ending in the `(--unattended)` marker, as the last output.
- **Do not publish and stop:** the no-publication line of § After the answer, as the last output, with no command.

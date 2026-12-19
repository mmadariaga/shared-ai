# Crystallization route choice (sai-explore only)

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Take the crystallized set to exactly one ending: the Plan hand-off, the Publish and stop close, `Parar` and its leave selector, or the start of a Direct Build slice. Nothing is published, branched, assigned, or run without an explicit answer, because every one of those actions reaches a shared system or the repository. The order is the expert checkpoint, then the shared batch (backlog, assignment, route), then the Direct Build batch when the route is `Direct build` and the backlog answer is valid and not `publish-stop`; the publication approval gate, the leave selector, the route-only retry after `Stay`, the branch-name and base `More` questions, and the existing-branch question are separate interactions, not batches. Done when `explore-slice@1` accepted `direct-build`, or a terminal close printed its output, or the leave selector resolved.

Fetch `@sai/policies/stage-machine-documents.md` for the block export, § Document amend procedure, and the document-emit delivery.
Fetch `@sai/policies/question-rounds.md` and follow it for every batch below.
Resolve every `<…-path>` tool placeholder below (`sai-state.js`, `change-document.js`, `to-backlog.js`, `to-pr.js`, `project-settings.js`) per `@sai/policies/tool-resolution.md`.

**Machine state.** `explore-slice@1` owns the inventory, the route gate, the set-wide answers, and every transition: read them from the `run` view of its latest response (`run.set`, `run.pending`, `run.active`, `run.publication`, `run.withheld`, `run.branch_strategy`, `run.continuation`), and read its rejections and their meaning in `node <sai-state-path> --help explore-slice@1`. After a compaction, `--set intent=publication` with no value returns the view and records nothing. Every slice-dependent step below acts on the first name of `run.pending`; never run `openspec list --json`, enumerate changes on disk, or re-sort names. `Plan` and `Parar` record and mark no slice.

**Fresh picker.** Every route question is a fresh picker; never reuse an earlier picker answer for a later slice or after a re-lock. While a slice is active, its own pointer stays authoritative, and the new set's checkpoint and questions wait until it closes.

**Pending execution.** After the checkpoint, when the first pending slice holds a parked Direct Build cursor (a `RESUMPTION_REQUIRED` answer, or the waiting pointer after a stop), Fetch? `@sai/commands/explore/direct-build-resume.md` and follow its § Pending execution instead of the batches below.

## Expert checkpoint

While the current set's checkpoint is pending, Fetch? `@sai/commands/explore/steps/expert-checkpoint.md` and complete it before anything below. It runs once per crystallized set, after the documents print, on every route.

## Shared batch

**Write scope.** Besides rule 1 of `instructions.md`, this file runs two exceptions and writes nothing else: `to-backlog` publication after its approval, with private temporary files outside the repository, and local branch creation and switching through `new-change-branch`. Choosing `per-slice` accepts every later chained branch in advance.

**Once per set.** Answers live in conversation state, scoped to the current set, and a new crystallization resets them (the published state excepted). A picker retry, a Plan hand-off, or a later slice repeats no completed action and re-asks no answered question.

**Batches.** Each batch is a round of `question-rounds.md`, asked through the harness-native picker with free-text input enabled (`AskUserQuestion` on Claude Code, `question` on opencode), in the user's language, with short context naming the crystallized work.

**Assignment inspection.** Before the batch opens, export every document of `run.set` and run once `node <to-backlog-path> inspect-assignment-set --input-file <request>` (request per its `--help`), with the originating issue as `origin` when the conversation started from one. The batch does not open without its result, because the assignment question's form and omission depend on every linked issue. Its `form` and `issues` feed the assignment question.

**Settled decisions notice.** When the context settled the backlog or the assignment decision, print one line in the user's language before the batch resolves, naming every settled decision so the user can correct it: `Backlog: skip (unchanged from the linked issue)` under the linked-issue rule, `Backlog: skip (unchanged since the last publication)` under the published-state rule, and `assignment: keep` for the sole-self-assignee keep. An explicit request to publish or to change the assignment, made before the route answer, discards that recorded answer and presents its question.

**Questions.** Ask only the questions that apply, in this order.

1. **Backlog question:** “Would you like to create or update a backlog item for this crystallized proposal?” Keep the word `backlog` in the question and option descriptions in every language. Options in this order, localized, with stable values: **Publish and continue with implementation** (`publish-continue`), **Publish and stop** (`publish-stop`), **Do not publish and continue with implementation** (`skip-continue`). The two publish options create or update the backlog; one `Publish` meaning covers both, because `to-backlog` resolves creation versus update. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).
   **Omitted when the context settles it**, recording `skip-continue` without preparing or publishing anything:
   - **Published state.** When one exists, it alone decides. Run `change-document.js compare-set --published-file <published state> --document-file <export> ...` over fresh exports of `run.set` in order; on `verdicts_required`, judge each returned hunk into a change verdicts file per its `--help` and run it again with `--change-verdicts-file`. Omit only on `unchanged`; `content` and `membership` present the question.
   - **Linked-issue rule.** Without a published state, omit only when every document has a linked issue, every section is agreed with source `issue`, the drift check ended `clean` or `declared-clean`, and the expert checkpoint applied no amendment with `amend_kind: content`. A section state or drift outcome no longer in context (after a compaction) presents the question. The comparison never reads the remote issue.
2. **Assignment question:** a conditional question, localized from “If an issue is linked or will be created, should it be assigned when implementation starts?”, asked once for the set; its answer is the set-level answer of `backlog-assignment.md` § Set-level answer, which applies it when each slice starts. Its condition is a backlog answer of `publish-continue` or `skip-continue`. By the inspection's `form`:
   - `concrete`: name the assignee (`actor`) and every affected issue before the picker, and each issue whose inspection `failed` with its `error` (nothing is recorded as `keep` for it), and say that nothing is assigned now and assignment runs when implementation starts. Options in this order, with stable values: **Assign** (`assign`), **Keep current responsibility** (`keep`; only when an issue has assignees, naming them), **Replace with the named user** (`replace`; only when an issue has assignees), **Skip assignment** (`skip`).
   - `intent`: ask it only when the backlog answer can be `publish-continue`, saying that the backlog provider's authenticated user is assigned once the issue exists; offer only **Assign** (`assign`) and **Skip assignment** (`skip`). It takes effect only under `publish-continue`.
   - `omit-keep`: leave it out and record the observed assignees as the sole-self-assignee no-op keep of `backlog-assignment.md` § Set-level answer.
   A compaction that loses the answer asks again, and a recorded `keep` never becomes `skip`. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).
3. **Route question:** “Which route should start for the first pending change?” Offer exactly these three options in this order, with these fixed labels and localized descriptions:
   1. Label `Direct build`. Description: implement, update specs, archive, and authorize one final local commit. Stable identity: `direct-build`.
   2. Label `Plan`. Description: take this change to a new chat with `/sai-plan`; start no worker. Stable identity: `plan`.
   3. Label `Parar`. Description: stop without starting a route. Stable identity: `stop`.
   The stable identities stay out of the picker text and are never accepted as text aliases. Say that `Direct build` and `Plan` authorize their scopes only once selected, and that `Plan` starts no worker and no wait. Only the exact returned fixed label selects a route: a typed route name, a cancelled picker, a free-text answer, or an answer that maps to no single option leaves the question unresolved, because a route authorizes writes and commits. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).

## Branch name and base preparation

On the first `Direct build` with all applicable shared answers settled and backlog other than `publish-stop`, after the shared batch and before § Direct Build batch, take the first page of candidate bases through the installed `new-change-branch` skill's *Prepare for a caller* (`inspect` only). This needs no branch name. Reuse the page on retry. Later slices with a settled strategy go straight to § Slice branch chain for `per-slice` or keep the current branch otherwise, then resume at the route emission in step 4 below.

**Display step inside the batch.** Only after `yes`, `shared`, or `per-slice`, derive the type and change name from the finalized stored document, clarifying only missing or ambiguous data. Use the `new-change-branch` `preview` operation for the principal issue on `shared` or the first pending slice otherwise. Pass the literal identifier `<id>` when the issue number will come from publishing the backlog, including issues of a slice set whose identity does not exist yet; pass a linked or already published identifier when known; omit the identifier when there is none. `preview` shows the final spelling for linked and no-id branches without Git validation or branch-existence lookup. Normalization and formatting stay in the `new-change-branch` skill; Explore does not duplicate them.

## Direct Build batch

Runs only when the route answer is exactly `Direct build`, the backlog answer is valid and not `publish-stop`, and § Branch name and base preparation ran. It is asked immediately after the shared batch, before backlog approval, publication, or origin transport, and before resolving the branch name. Its questions, each conditional:

1. **Branch question**, chosen by the size of `run.set`:
   - **One change:** “Would you like to create and switch to a local change branch for this crystallized proposal?” Options **Yes** (`yes`) and **No** (`no`), in that order. `No` leaves out the base question.
   - **A slice set:** localized from “Would you like to create a new branch?”, naming the crystallized work and saying that no branch is published. Options in this order, with stable values: **Yes, create a single one for the main issue** (`shared`), **Create one branch per slice** (`per-slice`), **Do not create anything** (`none`). `shared` creates one branch, named for the originating principal issue when there is one, which every slice reuses; `per-slice` names the pending branch for the first pending slice and follows § Slice branch chain; `none` keeps the current branch and leaves out the base question.
   Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).
   Apply the branch answer before presenting dependent questions in this same round: run the display step above for a new branch, or skip it entirely for `No` or `none`.
2. **Publication question:** § Publication question, only when its pre-check resolves no answer.
3. **Base question:** § Branch base question, while a branch can still be created.
4. **Continuation question:** § Direct Build continuation, only when more than one slice is pending and `run.continuation` is empty.

**After the batch answers**, once every applicable answer is settled, run only the applicable actions in this order; reuse a backlog disposition and identities already settled by an earlier route answer without publishing twice:

1. Resolve the backlog disposition when it is not already settled: `publish-continue` runs § Publication approval, its publication, and § Origin transport; `skip-continue` publishes nothing. If approval is cancelled, continue with the surviving linked identity or no id; retain existing failure recovery for an unsuccessful publication.
2. Resolve the real branch name: once the backlog disposition is settled, use `new-change-branch` `name` with the actual identity (created issue, linked issue, principal, or slice) at each applicable branch step without re-asking. For `No` or `none`, omit the base and all new-name operations, resolve no branch name, and use the current branch. Create the pending branch at § Branch creation point.
3. Record the final branch strategy (§ Branch strategy record) and a newly resolved publication answer (§ Publication question). Emit `--set intent=publication-withhold` instead when branch creation was skipped after a failure, or when the publication question named a pending branch that the branch answer (`no` or `none`) never creates: a consent given for one branch must never push another. Record a continuation answer with `--set intent=continuation --set value=<yes|no>`.
4. Emit `{intent: route-choice}`, then on acceptance run § Route start, then emit `{intent: direct-build}` and follow the pointer it returns.

An unresolved answer starts no route and creates no branch; the shared batch answers stay as they are.

## After the shared batch

`publish-stop` makes the assignment and route answers not applicable, even unanswered. When the route answer is `Direct build` and the backlog answer is valid and not `publish-stop`, § Branch name and base preparation and § Direct Build batch run immediately after the shared batch, before § Publication approval, publication, origin transport, or resolving the branch name; after the batch answers, § Direct Build batch's ordered actions run without another question. With `Plan`, `Parar`, `publish-stop`, or a pending shared-batch answer, the Direct Build batch does not open.

Handle `publish-stop` first regardless of route: run § Publication approval and then § Publish and stop close, even when the publication is cancelled or fails. Otherwise resolve pending applicable answers before acting. For `Plan` and `Parar`, settle the backlog before hand-off or leave selection: `publish-continue` runs § Publication approval and its publication including § Origin transport; `skip-continue` publishes nothing. On any continuing route, cancellation settles the disposition without publication; failure blocks the route until the user retries or stops the action. After the shared actions finish, later slices and `Stay` use the route question alone; if `Stay` leads to `Direct build`, reuse the settled backlog disposition and identities without publishing twice.

**Published state.** When publication succeeds for the whole set, retain the ordered `document_file` and `hash` actually used by `to-backlog`, as the published file of `change-document.js compare-set --help`, and the publication correspondence. These refs include every kept amendment and precede any origin write-back, so keep origin-transport exports out of them. A new crystallization keeps it; the next completed publication replaces it. A failed or cancelled latest attempt, a compaction that lost it, or a published file `compare-set` cannot read counts as no published state.

**Origin transport.** After `to-backlog` finishes with a completed publication, Fetch? `@sai/policies/backlog-origin-transport.md` and complete the mode of that publication before resolving the branch name. A publication with no `issue.url` transports nothing: report it and wait for the user to retry it or stop the action. A transport failure leaves this action pending and blocks the route; a correspondence kept only in conversation is not completion.

**Branch identity.** Pass one issue identity to `new-change-branch`: the current slice's issue for a single change or `per-slice`, the originating principal issue for `shared`; reuse an already-prepared initial branch. Once the backlog disposition is settled, use `name` with the actual identity (created issue, linked issue, principal, or slice) at each applicable branch step without re-asking. If approval is cancelled, continue with the surviving linked identity or no id; retain existing failure recovery for unsuccessful publication.

## Publication approval

Runs only for `publish-continue` and `publish-stop`. Prepare through the installed `to-backlog` skill's *Prepare for a caller* (in its `caller.md`), with the exported stored documents of `run.set`, whether the feature was sliced, the originating issue when there is one, and the crystallized context; keep the exact refs with the proposal for the published state. Show the complete proposal before the picker. This gate asks only about backlog publication.

**Publication approval:** the confirm, edit, and cancel question of the prepared proposal, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode). A proposal that reports `auto_approve: true` takes no question: show it in the text, unless the user asked in this conversation to review before publishing. Hand the answer back per the skill's *Act on a supplied answer* (in its `caller.md`). A reply that revises a change document rather than the proposal follows the material-change rule and a fresh checkpoint before publication.

**Free-text backlog answer.** It maps to exactly one value by intent: a bare affirmative to `publish-continue`, a request to only publish or only report to `publish-stop`, a plain decline to `skip-continue`; an ambiguous answer is clarified and stays pending. Free text never selects a route.

**Skill access.** Missing or denied access to `to-backlog` or `new-change-branch` leaves the action pending: report the blocker and ask whether to retry or skip, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), without substituting its mechanics.

## Publish and stop close

Runs after `to-backlog` finishes, whichever way: published; approval cancelled; ended without complete success after its recovery (`skills/universal/to-backlog/publication-recovery.md`); or skipped through § Skill access. A completed single publication of one stored document first runs its single-document origin transport; a transport left pending is reported and the origin waits for a retry. Then run § Terminal close and print, in the user's language, the actual outcome:

- **Published:** the issue link as `to-backlog` returned it, or the parent and every child for a sliced set.
- **Approval cancelled, or skipped after missing skill access:** no backlog item was published.
- **Recovery ended without complete success:** the result `to-backlog` reported. A sliced set may be partially published, so never claim nothing was published without that report.

Implementing the change needs a new `/sai-explore` invocation, for example one that imports the published issue; a later message in this chat presents no route picker.

## Plan hand-off

When the route answer is exactly `Plan`, export the first pending slice's stored document after any origin transport and run `node <change-document-path> plan-handoff --document-file <export>`, with `--slice` when `run.set` holds more than one document and `--correspondence-file <path>` when a publication correspondence exists (per its `--help`). If `plan-handoff` exits non-zero, show its error and print no example. Otherwise print the returned `block` as is, then tell the user in one sentence what to do with it:

- `form: url`: run it in a new chat.
- `form: placeholder`: in a new chat, replace the whole placeholder with the latest complete version of that slice's document shown here, expert amendments included, then run it; the placeholder alone is not valid input.

With more than one slice, add that this is the example for the first slice and that the user repeats it with the next slice after finishing the current one.

Then run § Terminal close and end the turn. Never ask the user to return to this chat.

## Leave selector

On `Parar`, open the leave selector of `instructions.md` rule 3 through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode). `Stay` re-presents only the route question; if it now selects `Direct build`, run § Branch name and base preparation and § Direct Build batch next, reusing the settled backlog disposition and identities without publishing twice.

## Branch creation point

The pending branch (single, `shared`, or the first `per-slice` branch) is created after the Direct Build batch answers, after the backlog disposition and the real branch name are resolved, and before the strategy record and `route-choice`. Hand `new-change-branch` the base answer as its supplied base, with the resolved name. With `per-slice`, record the branch as `slice_branches[<first pending slice>]`.

- **Unresolved base.** A missing, cancelled, or invalid base creates nothing and starts no route; re-present only that question.
- **Failed creation.** An obstacle under `@sai/policies/obstacle-escalation.md`, with the options `retry`, `skip`, and `stop`. `retry` prepares the chosen base again and repeats the creation. `skip` gives up the branch: the strategy becomes `none`, the slice runs on the current branch, and the recording step emits `publication-withhold`, because a consent given for the proposed branch must never push the current one. Each slice's closing report says why no branch was created and nothing was published. `stop` emits no route intent and leaves the branch pending.

## Slice branch chain

Applies only after `per-slice`. `slice_branches` (slice name to its branch) lives in conversation state for the set, so a resumed slice finds the branch this conversation prepared.

1. **Growth.** A later slice's branch is prepared only after the previous slice's Direct Build archive completed, with that slice's branch as its base.
2. **When.** Right before the slice starts, so no worker or snapshot runs on the previous slice's branch: for an automatic continuation, before `{intent: auto-continue}`; for a later route answer, before `route-choice`. The `per-slice` answer authorizes every creation and switch of the chain in advance.
3. **How.** Run `new-change-branch` with the slice's change name, the first branch's type, the slice's own issue identity when one exists, the previous slice's branch as supplied base, and `require_clean: true`; no base question.
4. **Uncommitted changes.** Create and start nothing: name the slice, say that the previous slice's work must be committed first, and wait; in automatic continuation, present the route picker for that slice instead. Retry the creation when the user reports the commit.
5. **Existing branch.** When `slice_branches` records the expected branch for this slice, resume on it: switch to it when it is not active, and create nothing. Otherwise ask one closed question, outside the batches, through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode): reuse the existing branch (switch to it and record it) or give a corrected name (run the skill again).
6. **Record.** Set `slice_branches[<slice name>]` to the prepared or reused branch.

## Branch base question

Asked in the Direct Build batch while a branch is pending: the branch answer was `yes`, `shared`, or `per-slice`, the bases are prepared, and the set has neither created nor given up its branch. Before the picker, name the exact branch that will be created, using the display name from `preview` (with the `<id>` placeholder while the issue number will come from publication), and say that nothing is created until the batch is answered. Offer the first page of prepared bases in their returned order, with the display names and warnings the skill returned, and the free-text entry. `More` re-presents the base question alone with the next page, before the batch's other answers take effect. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode).

## Publication question

The publication answer says whether each change of the set publishes a pull request when its automatic run ends. It is the held confirmation, in the sense of `safe-operations`, for the push and the request that each publishing slice performs on its branch, and authorizes nothing else.

**Pre-check before the batch**, first match wins and no question joins the batch:

1. `run.publication` is `yes` or `no`.
2. `node <project-settings-path> get pr.publishAfterRun --json --cwd <project-root>` returns `yes` or `no`: print `Project setting pr.publishAfterRun: <value>` once. Print its `warnings` verbatim; `ask`, an absent key, an invalid value, or a failed read leaves the question normal.

**Target.** Run `node <to-pr-path> target --cwd <project-root>`. For a `No` or `none` branch answer, omit the base and all new-name operations and use the current branch: run it without `--pending-branch`. Otherwise pass the display name from § Branch name and base preparation as one quoted `--pending-branch "<preview>"` argument. A `detached: true` answer with no pending branch asks nothing, records nothing, and reports that nothing is published because HEAD is detached.

**Question.** Before the picker, say in the user's language what a `yes` does and that a `no` pushes nothing, calling each slice a “change”, the request a “pull request”, and the route by its picker label: a Direct build change pushes its branch without force and publishes its pull request after its telemetry commit. Name the target's `branch` and `remote` so a `yes` confirms that exact operation; with a pending branch, say that it does not exist yet and is created after the batch; when `remote` is `null`, say that the remote cannot be read. With `per-slice`, each publishing change pushes its own branch and publishes its own pull request; with `shared`, every change updates the same pull request, which stays a draft until the last change of the set is built. The picker's question is this fixed sentence: in English “Should a pull request be published when each change's automatic run ends?”, and in Spanish, verbatim, “¿Quieres que se publique una pull request al terminar la ejecución automática de cada cambio?”. The options are fixed, with stable values: `yes`, label “Publish the PR/MR”, description “Push the branch and create or update its PR/MR” (Spanish “Publicar la PR/MR”, “Subir la rama y crear o actualizar su PR/MR”); `no`, label “Do not publish”, description “Push nothing and publish nothing” (Spanish “No publicar nada”, “No subir ni publicar nada”). In any other chat language, translate the sentence, labels, and descriptions, and keep “pull request” and “PR/MR” as written. Present it through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), with the same text and options on both.

**Answer.** An explicit decline resolves `no`; an absent, cancelled, or ambiguous answer stays unresolved. Store only `yes` or `no` for PR/MR publication. Record a resolved answer, from the question or the setting, with `--set intent=publication --set value=<yes|no>` at the recording step of § Direct Build batch, so a compaction neither loses it nor asks again. On a degraded store, hold it in conversation state for the set.

## Branch strategy record

At the recording step of § Direct Build batch, record a slice set's final `shared`, `per-slice`, or `none` with `--set intent=branch-strategy --set value=<shared|per-slice|none>`; a single change and an unasked question record nothing. On a degraded store, hold it in conversation state for the set. A single change is the strategy `single`: `run.set` holds one document.

## Selection and route state

**Single-slice amendment.** To correct one slice without re-crystallizing the set, run § Document amend procedure on the corrected document. A `content` amendment returns that slice to a fresh route picker; of a running slice, it disposes the slice's workers first, per `@sai/policies/subagent-coordinator.md` § Dispose; a running Direct Build slice re-exports its document for the card's next request.

**Correcting a slice.** Every correction or shortcut is one `goto` on `explore-slice@1`, per `--help explore-slice@1`. A rejection changes nothing: say in one line which move is available instead. A completed slice reopens only on the user's explicit request.

## Direct Build continuation

Asked in the Direct Build batch only when more than one slice is pending and `run.continuation` is empty. It follows `@sai/policies/question-context.md`: present this context first, localized, with `{pending_count}` the length of `run.pending` and `{active_change}` its first name:

> There are {pending_count} proposed slices still pending, in their proposed order. The current slice is {active_change}; it will finish first. I need your choice because each automatically started later slice makes up to one final local commit. Yes starts each remaining slice in order after its predecessor succeeds and authorizes up to one final local commit per automatically started slice (the archived change and, when telemetry is enabled, its change telemetry, squashed into that commit); nothing is pushed except by the set's publication answer. No lets this slice finish, then presents the native route picker for the next slice. If this slice fails, is cancelled, or needs intervention, no later slice starts.

Then ask “Should later slices start automatically after each successful slice?” through the harness-native picker (`AskUserQuestion` on Claude Code, `question` on opencode), with localized labels and descriptions and stable values, in this order:

- **Yes** (`yes`) — Start each later slice in order; authorize its one final local commit, push only by the set's publication answer.
- **No** (`no`) — After this slice succeeds, present the native route picker for the next slice.

`yes` authorizes only each later slice's local commits (its stage commits and the final commit that squashes them): chained branch switches stay authorized by `per-slice`, and each later issue's assignment by the set-level assignment answer. An explicit chat-stated `yes` or `no` later updates the answer with `--set intent=continuation --set value=<yes|no>`, and an explicit request to choose another route emits `--set intent=route-request`; neither interrupts a running slice nor dispatches anything.

## Route start

After `route-choice` is accepted and before the first dispatch, run § Terminal close without the chain retirement, as one same-turn batch: the route's workers own the research from here, and an armed explorer would keep waking the session.

## Terminal close

Dispose every live explorer as `@sai/policies/subagent-coordinator.md` § Dispose says, close the helper report directory with `subagent-reports.js close` once no live helper uses it, and retire the main-session chain as `@sai/policies/cache-warming.md` § Retire at terminal output says.

## Output

- **Direct Build start:** no output of its own; the `direct-build` pointer continues the turn.
- **Plan hand-off:** the `plan-handoff` block and its sentences, as the last output.
- **Publish and stop:** the outcome lines of § Publish and stop close, as the last output.
- **`Parar`:** the leave selector, then the output of its chosen option.

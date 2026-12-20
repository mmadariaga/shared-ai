# `/sai-explore`

## Command function

Helps think through an idea before committing to an implementation. It clarifies needs, compares alternatives, uncovers risks, and turns a large or unclear idea into manageable changes. Pass a change name to explore an existing change.

## Flags and behavior modifiers

- Closing selector: lets the user choose between `Direct build`, `Plan`, and `Parar` when the exploration is ready to continue.

## In detail

The user starts with an idea, a question, a problem with several possible explanations, or a decision that is not yet mature. The command discusses the goal, boundaries, scenarios, and alternatives until it is clear what is worth building and why.

If the idea is too large for one reviewable change, it splits it into a small, useful first result called a Walking Skeleton, followed by an ordered list of later changes. Each part is described so it can enter the workflow separately.

When Explore judges that a change or slice has no spec-level behavior, such as a pure refactor, tooling, or documentation change, it asks at crystallization whether the change document declares `Specs: none — <reason>`, once per such slice, with `yes` as the recommended answer. It proposes the reason, and you can edit it. The question states the consequence: no spec files and no delta sync at archive. When Explore recommends specs, it asks nothing, whatever the kind of change; you can still ask for the line, and it confirms the consequence first. The section headings, the keys of `## Change`, the literal `none` with its dash, `Depends on:` values, and `Backlog origin:` URL stay in English whatever the crystallization language is; only the reason is translated.

If it detects that the place where the feature would be added mixes too many responsibilities or does not offer a clear extension point, it may first propose a reorganization that preserves current behavior. This gives the new feature a clearer place to connect.

When the technical approach is uncertain or there are several plausible explanations for a bug, it may propose a disposable proof of concept. This experiment answers the question that separates the alternatives; it is not automatically considered part of the final product. An explicit decision is requested before running it. The POC runs in a dedicated sibling worktree on its own branch, created from your committed `HEAD`, so your checkout and its uncommitted changes are never touched. Whenever the POC lane ends, it asks whether to destroy the POC: on confirmation it removes both the worktree and the branch, and otherwise it keeps them and tells you where they are. Its verdict names one agreed candidate or `none`.

An issue enters through an issue URL (below) or as text that carries at least four of the six issue headings `## Problem`, `## Goal`, `## Scope`, `## Non-goals`, `## Open questions`, and `## Maturity`; any other text is explored as an ordinary idea, even if you call it an issue. When the conversation starts from an issue, you answer once whether to work on it. If you do, Explore reads each section of the issue (the problem and goal, the edge cases, the implementation notes) and treats a section as agreed only when the issue states it explicitly, including an explicit `None`. Sections the issue leaves absent, blank, or covered by an open question stay open, and the issue's content is their starting proposal. Explore then discusses only the open sections and any deviation it finds in an agreed one, and skips the stages whose data is already agreed. Open sections and their revisions are shown in your conversation language, while the document's language keeps its current rules. An issue given only as context seeds nothing.

You can also start from an issue by passing its URL as the whole argument: `/sai-explore https://github.com/owner/repo/issues/123`. When the whole argument is exactly one full `https://` URL with the issue shape of a supported provider (GitHub `/owner/repo/issues/N`, GitLab `/<group>/<project>/-/issues/N` or `/<group>/<project>/-/work_items/N`, Azure DevOps `.../_workitems/edit/N`; the query string and the fragment do not count), Explore announces the import in one line and runs the `from-backlog` skill in the same session once its own load is complete. The shape check is local and deterministic (`from-backlog.js detect`): no network call, no provider CLI, and no credentials decide it. After the import, Explore asks the same `work` or `context` question as above. The import is read-only: it writes no repository file, changes nothing at the provider, assigns nothing, and starts no route. If the issue cannot be resolved or read, Explore shows the concrete failure and offers `retry` or `stop`; on `stop` the exploration stays active with no candidate idea. An argument with other text, several URLs, a bare `#N`, a path-only reference, or a URL without an issue shape (a pull request, a repository, a documentation page) imports nothing and enters as ordinary idea content. Only a new invocation imports; a recovery load after a compaction never repeats the import, and a new `/sai-explore <url>` starts a new exploration.

Every issue takes one question round and deterministic tools. As soon as its complete content is in the conversation, Explore reads it once with `change-document.js sections` and shows a summary (link, state, title, goal, the counts of edge cases, implementation notes, and decisions, and every comment in full with its author); the full text appears once, in the document. When the issue agrees at least one section, Explore runs `issue-precheck.js` over the paths, `path:line` references, and symbols the issue cites, listing what the working tree does not hold before you decide; the precheck informs and never decides. Explore then asks the work question, and the drift check when a section is agreed, in one native round; a message that already states the intent to work answers the work question. For a `Ready to propose` issue with `work`, every section agreed, and a drift check that ends `declared-clean` or `validate` with no mismatch, `change-document.js compose` writes the change document from the issue's own text and the settled `## Change` lines instead of recomposing it; a `change-document.js check` or document-emit rejection, or a hygiene violation, falls back to model composition without stopping the run. Any other issue, any section left open, and any drift mismatch go through the stages, with the document composed by the model. A re-imported published change document skips the slicing assessment, because its origin exploration already sliced it.

The stage order is a default path, not a gate. You can ask to go back to an earlier stage at any time, and going back keeps what you already agreed; changing the problem or goal reopens the later sections with their content as a starting proposal. Moving forward needs the data of the stages it skips and stops at the route selector, which stays the only authorization of a route. When a move is not possible, Explore names what is missing and continues at the first stage that owns it. After crystallization, a slice that is stopped, running, or parked can be corrected and moved back to pending or to its first step in the same conversation, without resetting the exploration: completed slices and the publication answer stay. A correction that changes only the backlog or exploration origin keeps the route you chose; any other change returns the slice to pending and shows the route selector again. Every accepted move is listed with its reason in the closing report.

While no route is running (before the route selector is answered, and again whenever the
selector comes back for a later or parked slice), Explore does not let the chat drift out
of the exploration without you deciding it. When your message mainly asks to stop exploring
or to do other work, when Explore itself would propose going elsewhere, or when a
skill's close proposes or requires going elsewhere, a selector asks you to pick
**Stay**, **Pause**, or **Close**. Stay keeps exploring and does not run that request.
Pause keeps the stage, the agreed lists, and (after crystallization) the change documents and
the slice inventory, suspends the Explore contract (the read-only rule too, so the chat
may write files for the other request), and returns on `resume-explore` or a clear
request to go back; `resume-explore` without a paused exploration changes nothing.
Close ends the exploration, releases its explorers, and discards its state, the slice
inventory included. A cancelled
or dismissed selector counts as Stay. Implementation requests are idea content and
show no selector, a skill that only reports shows none, and neither does an explicit
`/sai-*` command; a new `/sai-explore` starts over, and discards a paused exploration.
A running Direct Build route keeps its own park and abandon rules.

The edge-case and implementation-detail lists use the optional third-party
`writing-for-agents` skill for wording: Explore drafts each list, runs a silent
review pass over it (after the probes on edge-case lists, and again after every
adjustment), and only then displays it. If the skill is unavailable, Explore
warns once (`Warning: the writing-for-agents skill is unavailable, so the list
is shown without its review.`), skips the review pass, and continues with its
own rules; the skill adds no requirements or permissions.
Direct Build also consults existing `SAI_LEARNINGS.md` as repository context.
Direct Build also creates the ADR or DDR records of the document's qualifying decisions, written by the implementer on the coordinator's order, inside the run's final commit.

In Claude Code and opencode, each E/I list question explains that a bare
`next-step` confirms the displayed list and advances. Confirmation applies only
to the latest complete list shown with that notice. If a side discussion changes
an item's meaning, or the notice was missing, Explore redisplays the complete
list and asks again before accepting confirmation. A revision paired with
`next-step` also waits for a new confirmation; discussion that changes no meaning
does not. An empty E list can still be recorded automatically, while an I list
containing `- None` requires your confirmation.

Explore records a change document set only when every document is dispatchable,
so any route you choose receives a document it can run. A dispatchable document follows the
change document format (`sai/policies/issue-format.md`), carries a confirmed empty list or at least one in-scope implementation
note (the implementation details stage proposes `- None` when no technical decision
qualifies and advances only on your confirmation; every slice of a sliced set, a
refactor-first slice 0 included, owns an item, and no item is repeated within a document
or left without a slice), and requests none of the following as work: creating planning
artifacts, running mutating git commands, dispatching subagents, or editing
published specs directly. Lines that merely mention these are judged as context.
A confirmed violation records nothing; Explore shows the clause, line, and evidence,
and corrects the change document.

The `Direct build` route retains the validated proposal outside the conversation context, so compaction does not change the next slice's input. If that proposal becomes unavailable or fails verification, execution stops before changes and offers recovery options, including emitting it again. Ask Explore to revise a pending or stopped slice; a running or completed slice cannot be amended. `Plan` gives you an example `/sai-plan` command for the first slice to run in a new chat. Correcting one slice's stored proposal keeps its route authorization when only origin lines or typographic details change; a content change returns that slice to the route question.
For the technical storage and verification rules, see
[change document transport](../../sai/policies/issue-format.md#change-document).

The normal route flow has at most two batches after the expert checkpoint: the shared batch and, when the route is `Direct build`, the Direct Build batch asked immediately after it, both before backlog publication and branch preparation. The publication approval gate, the leave selector, the route-only retry after `Stay`, and the branch-name and base `More` questions are separate interactions, not configuration batches.

### Expert checkpoint

The expert checkpoint runs once per crystallized set, after the documents display and before the shared batch, on every route. Explore reuses a mode already resolved in the conversation; otherwise it reads `expert.explore`. If the setting is absent, invalid, or unreadable, Explore asks the Start question first and repeats it if the answer is canceled, dismissed, or unusable.

`No` skips the pass; `auto` runs it and decides; `ask` runs it and asks about eligible corrections. Explore validates and stores kept corrections and displays the updated documents. A copy that fails validation is reported and discarded without changing its stored document. The shared batch waits for a completed review with every kept correction stored, or an explicit decline. A failed report offers retry or decline; an interrupted correction decision must be resolved or explicitly declined before continuing. Later slices reuse the completed checkpoint; a new crystallized set needs its own. `/sai-plan` keeps its own `expert.plan` answer.

### Shared batch

After the expert checkpoint completes, Explore opens one native batch with the questions whose context leaves them open, in this order: the backlog question, the assignment question, and the route question. When the route is `Direct build` and the backlog answer is valid and not `Publish and stop`, Explore asks the Direct Build batch immediately next, before resolving or publishing the backlog and before resolving the branch name; with `Plan`, `Parar`, `Publish and stop`, or a pending shared-batch answer that batch does not open. The route answer takes effect only after the backlog disposition is resolved, and `Publish and stop` takes precedence over the route and assignment answers.

The backlog question offers three options, in this order, with the same labels and stable values on both harnesses:

- `Publish and continue with implementation` (`publish-continue`): publishes after the publication approval below, then continues with the selected route.
- `Publish and stop` (`publish-stop`): publishes and ends the invocation, with no route. The assignment and route answers are not applicable: no branch is created, nothing is assigned, and only the publication approval runs. When `to-backlog` finishes, Explore prints the published issue link (the issue for a single change, or the parent and every child for a sliced set). If you cancel the approval, it says that nothing was published. If publication fails, it follows the `to-backlog` recovery and reports what that skill reported, which for a sliced set may be a partial publication. A later message in the same chat does not present the route picker; implementing the change needs a new `/sai-explore` invocation, for example one that imports the published issue.
- `Do not publish and continue with implementation` (`skip-continue`): skips the backlog action and continues with the selected route.

In Spanish the labels read `Publicar y continuar con la implementación`,
`Publicar y parar`, and `No publicar y continuar con la implementación`.
A free-text answer to the backlog question maps by intent: a bare "yes" means `publish-continue`, a request to only report or only publish means `publish-stop`, and a plain decline means `skip-continue`.

Explore compares the finalized post-checkpoint documents with the last completed publication. It omits the backlog question and records `skip-continue` when the ordered change set is unchanged and the documents differ at most in origin lines or in typographic details (spacing, letter case, punctuation, accents, or the spelling of the same word). The comparison tool returns only the differing words, and Explore judges each difference as typographic or content; any content difference asks the backlog question. Without a publication to compare against, it skips only when every document has a linked issue, every section was agreed from its issue, the drift check ended clean (or you declared it clean), and the expert pass made no content changes. Before the batch, one inspection covers every issue linked from the set's documents; the batch does not open without it. A set whose every document has a linked issue whose only assignee is you leaves out the assignment question and records `keep`. When the context settled either decision, one line before the batch names it, and an explicit request to publish or to change the assignment reopens its question.

The assignment question is conditional on the backlog answer continuing to implementation. It is asked once for the whole set and applies to every slice's issue when implementation starts. With a linked issue it names the concrete assignee and every affected issue; with no issue yet and a possible publication it uses its intent form. Options are `Assign`, `Keep current responsibility` (only with existing assignees), `Replace with the named user` (only with existing assignees), and `Skip assignment`. Nothing is assigned now.

The route question offers exactly these options, in this order, with fixed labels and stable values:

- `Direct build` (`direct-build`): implement, update specs, archive, and authorize one final local commit. It is the only unattended route.
- `Plan` (`plan`): take this change to a new chat with `/sai-plan`; start no worker.
- `Parar` (`stop`): stop without starting a route; it opens the leave selector.

Only an exact picker answer selects a route. A typed route name, a cancelled picker, an absent response, an `Other`/free-text answer, or an answer that maps to zero or multiple options selects no route and re-presents the batch.

### Publication approval

When the backlog answer is `publish-continue` or `publish-stop`, Explore prepares the proposal through `to-backlog` from the finalized stored documents and shows it before publishing. Unless the proposal reports `auto_approve: true` (the `publication.autoApprove` setting), one approval question offers confirm, edit, and cancel. Confirm approves only that exact proposal; edit returns to preparation; cancel skips only the publication. The backlog or route answer is never publication approval. Explore records the hashes of the documents actually published before writing issue URLs back into storage, where applicable.

### Route outcomes

- **`Plan`** prints one example command for the first pending slice. When that slice has its own published, importable backlog URL, the example is `/sai-plan <url>`. Otherwise Explore prints `/sai-plan` followed by the slice's intro placeholder — its first two or three lines, ending in `...` — and tells you to replace the entire placeholder with the latest complete version displayed for that slice, including any expert amendment. It reprints no document. With more than one slice, it says that this is the first slice's example and that you repeat the same procedure with the next slice after finishing. `Plan` passes through the expert checkpoint before the route question; the hand-off then creates no inventory, marks no slice, starts no worker, creates no branch, asks no publication, base, or continuation question, arms no wait, and ends the invocation.
- **`Parar`** starts no route. It opens the existing `Stay` / `Pause` / `Close` selector. `Stay` reopens only the route question, keeping the backlog and assignment answers; it does not replay them. `Pause` and `Close` follow the normal leave rules.
- **`Direct build`** asks the Direct Build batch below immediately after the shared batch, then resolves the backlog disposition and branch and runs the route.

### Direct Build batch

The Direct Build batch is asked immediately after the shared batch when the route is `Direct build` and the backlog answer is valid and not `Publish and stop`, before backlog approval or publication and before branch-name resolution. It asks the questions whose context leaves them open:

1. **Branch:** one branch question for the whole set. A single change asks whether to create and switch to a local branch. A slice set offers `shared`, `per-slice`, or `none`. No branch is published.
2. **PR/MR publication:** whether a pull request is published when the Direct build ends. It is asked once per set unless `pr.publishAfterRun` answers it, and it names the exact branch and remote. For a `No` or `none` branch answer it names the current branch; otherwise it names the prepared branch preview, which shows `<id>` while publication will supply the issue number. A `yes` authorizes pushing that branch without force, and creating or updating its request after the final commit; a `no` pushes nothing. A Direct build slice publishes a draft while later slices of a set on one shared branch remain pending, and a request ready for review otherwise (with `per-slice` branches or a single slice, each request is ready for review). Standalone `/sai-direct-build` publishes nothing.
3. **Base:** when a branch is pending, which prepared base to create it from. It shows the first page of suggested bases (three plus `More` when there are more than four); `More` shows the next page. The context names the branch from the display-only preview. A missing or cancelled answer leaves the choice pending: no branch is created and the route does not start. If branch creation fails and you explicitly skip it, the route uses the current branch and the set's publication answer becomes `no`, kept in the run state, so a context compaction cannot bring back an earlier `yes`.
4. **Auto-continue:** when several slices are pending, whether later slices start automatically after each successful slice. `Yes` starts each later slice in order and authorizes up to one final local commit per automatically started slice; `No` presents the route picker for the next slice after this one succeeds. A later `yes` or `no` in the chat, or a request to choose another route, updates the run state at once and takes effect when the running slice finishes; it survives a context compaction.

New branches are named `<type>/<id>_<name_with_underscores>` (or `<type>/<name_with_underscores>` without an identifier); existing branches are never renamed. Before publication the branch name shown in the batch uses a display-only `<id>` placeholder when the issue number will come from publishing the backlog, including a slice set whose issue does not exist yet; linked and no-identifier branches show their final spelling, and no branch name is resolved early. After publication the real number replaces the placeholder without asking again, and the real name is resolved then. Each later `per-slice` branch starts from the previous slice's branch, in dependency order, immediately before its slice starts and only after the previous slice is completed by its archive. Uncommitted changes stop the creation until you commit them. If a slice's expected branch already exists, the slice resumes on it when this conversation prepared it; otherwise you choose between reusing it and giving a corrected name.

The branch answer takes effect only on the `Direct build` route; the expert mode applies to the checkpoint before the shared batch, whatever route is chosen. After both batches are answered, the normal path resolves the backlog disposition (approval when applicable, publication, and origin transport), resolves the real branch name, creates the branch, and starts the route without another question. Assignment runs only when implementation starts, which re-verifies it. If an applicable answer is missing or unclear, Explore keeps the valid answers and asks only for the unresolved ones before taking action. If publication approval is cancelled, Explore continues with the surviving linked identity or none; publication failures keep their existing recovery.

`Direct build` authorizes implementation, the optional expert agent, retroactive specs, archive, and one final local commit (the archived change and its change telemetry); it pushes and publishes a request only when the set's publication answer is `yes`. It resolves the expert agent answer once at Start (the `expert.build` setting, else a question with `No`, `Yes, decide the corrections`, and `Yes, ask me before keeping them`) and runs that expert agent pass after the specs backfill and before the archive. The mechanics of the implementer start run through the `direct-build.js` tool in two calls, `prepare` and `launch`, around the expert question and the backlog assignment. The backfill worker start runs through the same tool in two more calls, `backfill-prepare` and `backfill-launch`: the first stages the implementer's owned paths, opens the transfer directory, and records whether the change needs a backfill worker or only the two deterministic drafts, and the second, on the worker route, returns the worker's creation message. The implementer of each slice, `auto_continue` slices included, starts only after that slice's backlog assignment is recorded in the run state (`done`, `skipped`, or `n/a` for a slice with no linked issue or an answer not to assign); until then the start is refused. For slices, the selector repeats per slice.

Calling any skill in these batches runs it in the current conversation and keeps its details, validation, errors, and cancellation handling. These questions are asked on Claude Code and opencode whenever they apply, and branch preparation permits no code edits. The backlog question and option descriptions retain the word `backlog` in every language.

Before writing retroactive specs, Direct Build applies the same
[complete-draft OpenSpec validation as standalone backfill](sai-backfill.md#in-detail),
in a private temporary project against current specifications. Changed inputs
require validation again; a rejected or incomplete check authorizes no draft
writes. Independent archive checks still run.

An interrupted Direct Build can resume in the same conversation. It retains
its agents, accepted work, verification references, recovery counters, and the
original authorization for one final local commit. Resumption continues the first
pending step; it does not start implementation again or offer Plan as a
replacement. Available agents are continued before any permitted replacement.
Invalid responses are corrected by their author and validated unchanged before
work is accepted. Recovery uses only the remaining attempts. When intervention
is needed, the choices address the actual blocker or leave execution stopped.
An uncertain commit is checked before continuing: a confirmed commit consumes
the original authorization once; an unknown result remains stopped. Nothing is
pushed. Claude Code and opencode use the same rules through their native agent
continuation mechanisms. Resumption in a new conversation is not supported.

Full Direct Build workers deliver reports through private files and return
only a path and hash. One validator operation checks the hash and validates
the same bytes, without coordinator copying. Failed delivery, invalid content,
and a call with no response remain distinct. Recovery uses the existing attempt
limits without asking for instructions on recoverable errors. Confirmed archive
moves and commits are not repeated to recover a report. Unresolved verification
retains the reports and evidence and closes with what completed and what remains
unchecked. The initial readiness exchange, POC, and standalone backfill and
archive behavior are unchanged in Claude Code and opencode.

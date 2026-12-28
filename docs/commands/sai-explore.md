# `/sai-explore`

## Command function

Helps think through an idea before committing to an implementation. It clarifies needs, compares alternatives, uncovers risks, and turns a large or unclear idea into manageable changes. Pass a change name to explore an existing change.

## Flags and behavior modifiers

- Closing selector: lets the user choose between `Direct build` and `Plan` when the exploration is ready to continue, and the backlog question offers the stop choices. It marks one of the two as recommended. `Direct build` and `Plan` print a command for a new chat and start no worker.

## In detail

The user starts with an idea, a question, a problem with several possible explanations, or a decision that is not yet mature. The command discusses the goal, boundaries, scenarios, and alternatives until it is clear what is worth building and why. When the idea corrects a problem, it recommends the fix at the cause over a workaround and shows what that fix costs, even when it goes beyond the scope of the idea. It recommends a workaround only when no such fix is possible, and always says that it is one. You can still choose a workaround: it is recorded as an accepted trade-off.

If the idea is too large for one reviewable change, it splits it into a small, useful first result called a Walking Skeleton, followed by an ordered list of later changes. Each part is described so it can enter the workflow separately.

When Explore judges that a change or slice has no spec-level behavior, such as a pure refactor, tooling, or documentation change, it asks at crystallization whether the change document declares `Specs: none — <reason>`, once per such slice, with `yes` as the recommended answer. It proposes the reason, and you can edit it. The question states the consequence: no spec files and no delta sync at archive. When Explore recommends specs, it asks nothing, whatever the kind of change; you can still ask for the line, and it confirms the consequence first. The section headings, the keys of `## Change`, the literal `none` with its dash, `Depends on:` values, and `Backlog origin:` URL stay in English whatever the crystallization language is; only the reason is translated.

If it detects that the place where the feature would be added mixes too many responsibilities or does not offer a clear extension point, it may first propose a reorganization that preserves current behavior. This gives the new feature a clearer place to connect.

When the technical approach is uncertain or there are several plausible explanations for a bug, it may propose a disposable proof of concept. This experiment answers the question that separates the alternatives; it is not automatically considered part of the final product. An explicit decision is requested before running it. The POC runs in a dedicated sibling worktree on its own branch, created from your committed `HEAD`, so your checkout and its uncommitted changes are never touched. Whenever the POC lane ends, it asks whether to destroy the POC: on confirmation it removes both the worktree and the branch, and otherwise it keeps them and tells you where they are. Its verdict names one agreed candidate or `none`.

An issue enters through an issue URL (below) or as text that carries at least four of the six issue headings `## Problem`, `## Goal`, `## Scope`, `## Non-goals`, `## Open questions`, and `## Maturity`; any other text is explored as an ordinary idea, even if you call it an issue. When the conversation starts from an issue, you answer once whether to work on it. If you do, Explore reads each section of the issue (the problem and goal, the edge cases, the implementation notes) and treats a section as agreed only when the issue states it explicitly, including an explicit `None`. Sections the issue leaves absent, blank, or covered by an open question stay open, and the issue's content is their starting proposal. Explore then discusses only the open sections and any deviation it finds in an agreed one, and skips the stages whose data is already agreed. Open sections and their revisions are shown in your conversation language, while the document's language keeps its current rules. An issue given only as context seeds nothing.

You can also start from an issue by passing its URL as the whole argument: `/sai-explore https://github.com/owner/repo/issues/123`. When the whole argument is exactly one full `https://` URL with the issue shape of a supported provider (GitHub `/owner/repo/issues/N`, GitLab `/<group>/<project>/-/issues/N` or `/<group>/<project>/-/work_items/N`, Azure DevOps `.../_workitems/edit/N`; the query string and the fragment do not count), Explore announces the import in one line and runs the `from-backlog` skill in the same session once its own load is complete. The shape check is local and deterministic (`from-backlog.js detect`): no network call, no provider CLI, and no credentials decide it. After the import, Explore asks the same `work` or `context` question as above. The import is read-only: it writes no repository file, changes nothing at the provider, assigns nothing, and starts no route. If the issue cannot be resolved or read, Explore shows the concrete failure and offers `retry` or `stop`; on `stop` the exploration stays active with no candidate idea. An argument with other text, several URLs, a bare `#N`, a path-only reference, or a URL without an issue shape (a pull request, a repository, a documentation page) imports nothing and enters as ordinary idea content. Only a new invocation imports; a recovery load after a compaction never repeats the import, and a new `/sai-explore <url>` starts a new exploration.

Every issue takes one work question and deterministic tools. As soon as its complete content is in the conversation, Explore reads it once with `change-document.js sections` and shows a summary (link, state, title, goal, the counts of edge cases, implementation notes, and decisions, and every comment in full with its author); the full text appears once, in the document. When the issue agrees at least one section, Explore runs `issue-precheck.js` over the paths, `path:line` references, and symbols the issue cites, listing what the working tree does not hold before you decide; the precheck informs and never decides. Explore then asks the work question; a message that already states the intent to work answers it. When the issue agrees at least one section, the drift check asks no question: Explore compares each agreed section with the current code, unless you stated that the issue has drifted, and an issue with no agreed section runs no drift check. For a `Ready to propose` issue with `work`, every section agreed, and a drift check that finds no mismatch, `change-document.js compose` writes the change document from the issue's own text and the settled `## Change` lines instead of recomposing it; a `change-document.js check` or document-emit rejection, or a hygiene violation, falls back to model composition without stopping the run. Any other issue, any section left open, and any drift mismatch go through the stages, with the document composed by the model. A re-imported published change document skips the slicing assessment, because its origin exploration already sliced it.

Before showing each non-empty `E` or `I` list, including revisions, Explore checks its paths. It checks the document again at crystallization, including paths in already agreed sections. A unique match (`orders/application` for `web/src/features/orders/application`) expands automatically with a one-line notice. With several or no matches, Explore uses the conversation first and asks only if needed, showing any candidates. Paths the change creates stay as written. At issue intake, a unique match is shown before the work question and does not by itself reopen a section; the correction happens at crystallization.

The stage order is a default path, not a gate. You can ask to go back to an earlier stage at any time, and going back keeps what you already agreed; changing the problem or goal reopens the later sections with their content as a starting proposal. Moving forward needs the data of the stages it skips and stops at the route selector, which stays the only authorization of a route. When a move is not possible, Explore names what is missing and continues at the first stage that owns it. After crystallization, ask Explore to revise a slice's stored proposal in the same conversation, without resetting the exploration: the next hand-off prints the revised document and the publication answer stays. Every accepted move is listed with its reason in the closing report.

Until it prints a hand-off, Explore does not let the chat drift out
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

The edge-case and implementation-detail lists use the optional third-party
`writing-for-agents` skill for wording: Explore drafts each list, runs a silent
review pass over it (after the probes on edge-case lists, and again after every
adjustment), and only then displays it. If the skill is unavailable, Explore
warns once (`Warning: the writing-for-agents skill is unavailable, so the list
is shown without its review.`), skips the review pass, and continues with its
own rules; the skill adds no requirements or permissions.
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

Explore keeps the validated proposal outside the conversation context, so compaction does not change the next hand-off. Ask Explore to revise a slice's proposal at any time before its hand-off; the next hand-off uses the latest document. `Direct build` and `Plan` give you an example command for the first slice to run in a new chat. Correcting one slice's stored proposal never starts a route.
For the technical storage and verification rules, see
[change document transport](../../sai/policies/issue-format.md#change-document).

Explore asks at most two questions after the expert checkpoint: the backlog question and the route question, in that order. The publication approval gate is a separate interaction. Explore never asks a branch, base, assignment, pull-request publication, or continuation question: `/sai-plan` and `/sai-direct-build` ask their own when you run them.

### Expert checkpoint

The expert checkpoint runs once per crystallized set, after the document emit, on every route. The change documents print once, when the checkpoint completes, before the backlog question; no document prints while it is pending unless you ask for one, and a document you asked for prints again at completion only if it changed. If crystallization stops on an error before the checkpoint, the documents print at that point, except after repeated validation failures, which print only the violations. Explore reuses a mode already resolved in the conversation; otherwise it reads `expert.explore`. If the setting is absent, invalid, or unreadable, Explore asks the Start question first and repeats it if the answer is canceled, dismissed, or unusable.

`No` skips the pass; `auto` runs it and decides; `ask` runs it and asks about eligible corrections. Explore validates and stores kept corrections; the documents printed at completion include them. In `ask` mode you choose from the findings list, before the documents print. A copy that fails validation is reported and discarded without changing its stored document. The backlog question waits for a completed review with every kept correction stored, or an explicit decline. A failed report offers retry or decline; an interrupted correction decision must be resolved or explicitly declined before continuing. Later slices reuse the completed checkpoint; a new crystallized set needs its own. `/sai-plan` keeps its own `expert.plan` answer.

### Backlog question

After the expert checkpoint completes, Explore asks the backlog question. A `Publish and continue` answer publishes before the route question, so the hand-off can use the issue URL; `Publish and stop` and `Do not publish and stop` take precedence over the route question, which is not asked.

The backlog question offers four options, in this order, with the same labels and stable values on both harnesses:

- `Publish and continue with implementation` (`publish-continue`): publishes after the publication approval below, then continues with the selected route.
- `Publish and stop` (`publish-stop`): publishes and ends the invocation, with no route. The route question is not asked, and only the publication approval runs. When `to-backlog` finishes, Explore prints the published issue link (the issue for a single change, or the parent and every child for a sliced set). If you cancel the approval, it says that nothing was published. If publication fails, it follows the `to-backlog` recovery and reports what that skill reported, which for a sliced set may be a partial publication. After a complete publication with its issue URL, Explore also prints `/sai-plan <url> (--unattended)` and `/sai-direct-build <url> (--unattended)` for a new chat, each once, with no recommendation mark, and beside each one sentence on what it publishes once you remove both parentheses (a draft request for Plan, a request ready for review for Direct Build). For a sliced set, both use the URL of the first pending child, and you repeat the chosen command with each next child's URL in a new chat after finishing the previous one. When the URL is unavailable, or the publication is cancelled, skipped, or incomplete, Explore cites no command. A later message in the same chat does not present the route picker.
- `Do not publish and continue with implementation` (`skip-continue`): skips the backlog action and continues with the selected route.
- `Do not publish and stop` (`skip-stop`): publishes nothing, asks no route question, and does not open the leave selector. Explore prints that no backlog item was published and cites no command.

In Spanish the labels read `Publicar y continuar con la implementación`,
`Publicar y parar`, `No publicar y continuar con la implementación`, and `No publicar y parar`.
A free-text answer to the backlog question maps by intent: a bare "yes" means `publish-continue`, a request to only report or only publish means `publish-stop`, a decline that asks to continue means `skip-continue`, and a request to stop without publishing means `skip-stop`. A plain decline that does not say whether to continue or stop is clarified and stays pending.

Explore always asks the backlog question, even when the context would settle it, so the stop option always exists.

### Route question

The route question is asked after the backlog answer is resolved, and not after `publish-stop` or `skip-stop`. It offers exactly these two options, in this order, with fixed labels and stable values:

- `Direct build` (`direct-build`): print the `/sai-direct-build` command for a new chat; start no worker.
- `Plan` (`plan`): print the `/sai-plan` command for a new chat; start no worker.

Explore marks one of the two options as recommended by appending ` (Recommended)` to its label; the suffixed label selects the same route. `Plan` is recommended when the change needs new specs and tests, needs careful design, benefits from tests-first implementation, or is large, which includes a bug that needs new specs or tests or that is large. Otherwise `Direct build` is recommended for a bug or a small, clear change without specs. If neither description fits, `Plan` is recommended.

Only an exact picker answer selects a route. A typed route name, a cancelled picker, an absent response, an `Other`/free-text answer, or an answer that maps to zero or multiple options selects no route and re-presents the question.

### Publication approval

When the backlog answer is `publish-continue` or `publish-stop`, Explore prepares the proposal through `to-backlog` from the finalized stored documents and shows it before publishing. Unless the proposal reports `auto_approve: true` (the `publication.autoApprove` setting), one approval question offers confirm, edit, and cancel. Confirm approves only that exact proposal; edit returns to preparation; cancel skips only the publication. The backlog or route answer is never publication approval. Explore records the hashes of the documents actually published before writing issue URLs back into storage, where applicable.

### Route outcomes

- **`Direct build`** and **`Plan`** show only the command of the route you chose, for the first pending slice. You get one command ending in the inert `(--unattended)` marker: for an eligible issue URL, the command with that URL; for an ineligible target, one intro placeholder ending in `...`, with the marker on its first line. Direct Build requires the latest document: unpublished amendments can leave the URL usable for Plan alone. Replace a placeholder entirely with the latest complete document including expert amendments; the placeholder alone is invalid. Removing both parentheses of the marker makes the run unattended: by default it can push and publish a request, draft for Plan or ready for review for Direct Build, subject to publication overrides and guards. Repeat the command in a new chat for each next slice after finishing the previous one. Explore chains no slice and resumes none. Both hand-offs pass through the expert checkpoint before the route question; the hand-off then marks no slice, starts no worker, creates no branch, asks no publication, base, assignment, or continuation question, arms no wait, and ends the invocation.

`/sai-direct-build` and `/sai-plan` ask the branch, assignment, and publication questions of their own run. See [`/sai-direct-build`](sai-direct-build.md) and [`/sai-plan`](sai-plan.md).

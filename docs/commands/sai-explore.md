# `/sai-explore`

## Command function

Helps think through an idea before committing to an implementation. It clarifies needs, compares alternatives, uncovers risks, and turns a large or unclear idea into manageable changes. Pass a change name to explore an existing change.

## Flags and behavior modifiers

- Closing selector: lets the user choose between `Manual`, `Plan - Unattended`, and `Direct Build - Unattended` when the exploration is ready to continue.

## In detail

The user starts with an idea, a question, a problem with several possible explanations, or a decision that is not yet mature. The command discusses the goal, boundaries, scenarios, and alternatives until it is clear what is worth building and why.

If the idea is too large for one reviewable change, it splits it into a small, useful first result called a Walking Skeleton, followed by an ordered list of later changes. Each part is described so it can enter the workflow separately.

When a change or slice has no spec-level behavior, such as a pure refactor, tooling, or documentation change, Explore asks at crystallization whether the change document declares `Specs: none — <reason>`, once per such slice. It proposes the reason, and you can edit it. The question states the consequence: no spec files and no delta sync at archive. You can also ask for the line on a change Explore did not flag; it confirms the consequence first. A change with spec-level behavior gets no such question. The section headings, the keys of `## Change`, the literal `none` with its dash, `Depends on:` values, and `Backlog origin:` URL stay in English whatever the crystallization language is; only the reason is translated.

If it detects that the place where the feature would be added mixes too many responsibilities or does not offer a clear extension point, it may first propose a reorganization that preserves current behavior. This gives the new feature a clearer place to connect.

When the technical approach is uncertain or there are several plausible explanations for a bug, it may propose a disposable proof of concept. This experiment answers the question that separates the alternatives; it is not automatically considered part of the final product. An explicit decision is requested before running it. The POC runs in a dedicated sibling worktree on its own branch, created from your committed `HEAD`, so your checkout and its uncommitted changes are never touched. Whenever the POC lane ends, it asks whether to destroy the POC: on confirmation it removes both the worktree and the branch, and otherwise it keeps them and tells you where they are. Its verdict names one agreed candidate or `none`.

When the conversation starts from an issue, you answer once whether to work on it. If you do, Explore reads each section of the issue (the problem and goal, the edge cases, the implementation notes) and treats a section as agreed only when the issue states it explicitly, including an explicit `None`. Sections the issue leaves absent, blank, or covered by an open question stay open, and the issue's content is their starting proposal. Explore then discusses only the open sections and any deviation it finds in an agreed one, and skips the stages whose data is already agreed. Open sections and their revisions are shown in your conversation language, while the document's language keeps its current rules. An issue given only as context seeds nothing. A `Ready to propose` issue takes the fast path described with the issue URL import below, whatever its source.

You can also start from an issue by passing its URL as the whole argument: `/sai-explore https://github.com/owner/repo/issues/123`. When the whole argument is exactly one full `https://` URL with the issue shape of a supported provider (GitHub `/owner/repo/issues/N`, GitLab `/<group>/<project>/-/issues/N` or `/<group>/<project>/-/work_items/N`, Azure DevOps `.../_workitems/edit/N`; the query string and the fragment do not count), Explore announces the import in one line and runs the `from-backlog` skill in the same session once its own load is complete. The shape check is local and deterministic (`from-backlog.js detect`): no network call, no provider CLI, and no credentials decide it. After the import (and, for an issue that is not mature, the project assessment), Explore asks the same `work` or `context` question as above. The import is read-only: it writes no repository file, changes nothing at the provider, assigns nothing, and starts no route. If the issue cannot be resolved or read, Explore shows the concrete failure and offers `retry` or `stop`; on `stop` the exploration stays active with no candidate idea. An argument with other text, several URLs, a bare `#N`, a path-only reference, or a URL without an issue shape (a pull request, a repository, a documentation page) imports nothing and enters as ordinary idea content. Only a new invocation imports; a recovery load after a compaction never repeats the import, and a new `/sai-explore <url>` starts a new exploration.

A `Ready to propose` issue takes one question round and deterministic tools instead of the full presentation and the project assessment. As soon as its complete content is in the conversation, Explore reads it once with `change-document.js sections`, shows a summary (link, state, title, goal, the counts of edge cases, implementation notes, and decisions, and every comment in full with its author), and runs `issue-precheck.js` over the paths, `path:line` references, and symbols the issue cites, listing what the working tree does not hold before you decide. The precheck informs and never decides. Explore then asks the work question and the drift check in one native round, and a message that already states the intent to work answers the work question. With `work`, every section agreed, and a drift check that ends `declared-clean` or `validate` with no mismatch, `change-document.js compose` writes the change document from the issue's own text and the settled `## Change` lines instead of recomposing it; the full text appears once, in the document, and a `change-document.js check` or document-emit rejection, or a hygiene violation, falls back to model composition without stopping the run. An issue that is not `Ready to propose`, any section left open, and any drift mismatch keep today's flow. A re-imported published change document skips the slicing assessment, because its origin exploration already sliced it.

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
Running Plan and Direct Build routes keep their own park and abandon rules.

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

Plan - Unattended and Direct Build - Unattended retain the validated proposal
outside the conversation context, so compaction does not change the next slice's
input. If that proposal becomes unavailable or fails verification, execution
stops before changes and offers recovery options, including emitting it again.
Ask Explore to revise a pending or stopped slice; a running or completed slice
cannot be amended. Manual gives you the change document to paste into a new chat.
For the technical storage and verification rules, see
[change document transport](../../sai/policies/issue-format.md#change-document).

After displaying the complete change document set and before round 1, Explore asks once which expert agent mode to use if `expert.explore` is absent or invalid. The native picker offers the same three answers as the Start question of the other commands, in order:

- `No` skips the checkpoint, as does cancelling or dismissing the question. No worker starts, no report directory is created, and no expert-related write occurs.
- `Yes, decide the corrections` runs the expert agent pass and settles every finding without asking.
- `Yes, ask me before keeping them` runs the expert agent pass and asks once which corrections to keep, only when there is at least one correction. You can choose from the offered keep or discard options, or name correction identifiers in a free-text answer.

A stored `no`, `auto`, or `ask` skips the mode question and applies that mode. Explore does not save the answer and reads the setting again on a later invocation. If the expert agent pass runs, one independent expert reads every document against its agreed Goal, Scope, Capabilities, and Edge cases. Kept corrections are validated, applied, and printed before round 1; a corrected copy that fails validation leaves the stored document unchanged. This is separate from the plan commands' review rounds.

It then asks, normally, in three conditional rounds, each one native interaction (on opencode, one call
per question when its picker takes a single question; on Claude Code, a round with
more than four questions takes consecutive calls that count as one round). Round 1: whether to
create or update a backlog item through `to-backlog` and whether to continue to
implementation (three options, below), whether to create and
switch to a local branch through `new-change-branch`, and whether to assign the
linked issue when implementation starts. An existing issue's question names the
concrete user; when no issue exists yet but backlog creation is selected, it asks
the intent to assign the authenticated user once the issue exists. Without a
linked issue or planned creation, the assignment question is left out. A set
whose every document has a linked issue whose only assignee is you is also left
out: the set records `keep` and nothing is assigned. A set with a linked issue
whose change names and documents are unchanged since the last completed
publication in this conversation, or changed only in their origin lines, skips
the backlog question and records `skip-continue`. With no publication in this
conversation, the question is also skipped when every document has a linked
issue, every section was agreed from that issue, and the drift check ended clean (or you declared it clean)
(for example, an imported issue you did not change). Without a linked issue the
question is always asked, and the comparison is local and never re-reads the
issue. When the context settled either decision, one line before the rounds names
it, and an explicit request to publish or to change the assignment reopens its
question.
The branch and assignment questions are conditional: they take effect only when
the backlog answer continues to implementation.
Round 2: the exact publication approval (it is not presented when the
backlog answer skips publication or the publication needs no approval). Round 3: the
route; for several pending slices, whether later Direct Build slices start
automatically (ignored unless you choose Direct Build); and, when you chose to create a
branch, its base. The base question is asked once per crystallized set, in the first
round 3, immediately before the publication question; it shows the first page of
the suggested bases (three bases plus `More` when there are more than four), and
`More` shows the next page inside the same round. Round 3 also asks once per
crystallized set whether the slices publish a request when their route ends, unless the
[`pr.publishAfterRun`](../project-settings.md#plan-publication-answer) setting
answers it. A Plan slice hands the answer to `/sai-plan`, which publishes a draft
request; a Direct Build slice pushes its branch without force and publishes its request
after its telemetry commit, as a draft while later slices of a set that shares one branch
are still pending and ready for review for the last one (with `per-slice` branches, or
a single slice, each request is ready for review); a Manual slice ignores it.
The answer is kept for the whole set, so later slices ask nothing, and a failed
publication never stops a slice. Standalone `/sai-direct-build` publishes nothing. Each
answer authorizes only its own action; a missing or ambiguous answer leaves it
pending, and cancelling publication skips only the publication. Publication
runs first, then the branch is named with the created issue's identifier and its
bases are prepared; the branch is created right after you answer round 3 with a
valid route, before the route starts (for Manual, before the hand-off, which names
the branch); assignment runs only when implementation starts, which re-verifies it.
A publication `edit`, `More` for bases, an ambiguous branch name, or an
assignee conflict adds an interaction outside the rounds. Answer Yes, No, or
free text with instructions or a clarification request. No skips only that
action; ambiguous intent is clarified before anything runs. A free-text answer to
the backlog question maps by intent: a bare "yes" means `publish-continue`, a
request to only report or only publish means `publish-stop`, and a plain
decline means `skip-continue`. Each accepted skill
runs in the current conversation and keeps its details, validation, errors, and
cancellation handling. These questions are asked on Claude Code and opencode whenever they apply, and
branch preparation permits no code edits. The backlog
question and option descriptions retain the word `backlog` in every language
(for example, “¿Quieres crear o actualizar el backlog con esta propuesta?”).
Publication approval remains a separate answer bound to the exact proposal `to-backlog` prepared.

Three more questions are asked only when their context leaves the answer open.
The downstream review invitation is offered unless your turn's main intent is to
enter the review loop, in any language; a request to review a specific artifact is
served first under the artifact-review gate, and it follows the same condition. A
turn that `next-step` advancement recognizes, including an explicit request to
review edge cases, is never answered with the maturity question or its selector. The
artifact-review language gate uses an explicit language statement for the artifact
set it names, or for the set of the review turn it is made in, and asks only when
no statement and no English turn settles it.

The backlog question offers three options, in this order, with the same labels and
stable values on both harnesses:

- `Publish and continue with implementation` (`publish-continue`): publishes as the
  former Yes did, then the flow continues unchanged with the branch, assignment,
  and route questions.
- `Publish and stop` (`publish-stop`): publishes and ends the invocation, with no
  route question. Its branch and assignment answers are not applicable: no branch
  is created, nothing is assigned, and round 2 asks only the publication approval.
  When `to-backlog` finishes, Explore prints the published issue link (the issue
  for a single change, or the parent and every child for a sliced set). If you cancel
  the approval, it says that nothing was published. If publication fails, it follows
  the `to-backlog` recovery and reports what that skill reported, which for a sliced
  set may be a partial publication. A later message in the same chat does not
  present the route picker; implementing the change needs a new `/sai-explore`
  invocation, for example one that imports the published issue.
- `Do not publish and continue with implementation` (`skip-continue`): skips the
  backlog action and continues as the former No did.

In Spanish the labels read `Publicar y continuar con la implementación`,
`Publicar y parar`, and `No publicar y continuar con la implementación`.
New branches are named `<type>/<id>_<name_with_underscores>` (or
`<type>/<name_with_underscores>` without an identifier); existing branches are
never renamed.

A single change keeps the Yes/No branch question. A slice set (more than one
recorded change) gets one three-choice question instead, in your language, which
is always asked (for example, “¿Quieres crear una nueva
rama?”):

- `Sí, crea una única para la issue principal` (`shared`): one branch, created
  right after you choose the route and reused by every slice.
- `Crear una rama por slice` (`per-slice`): each slice gets its own branch. The
  first is created right after you choose the route and starts from the base you
  select in round 3. Each later branch starts from the
  previous slice's branch, in dependency order, so independent slices inherit the
  preceding branch's changes too. A later branch is created immediately before
  its slice starts, including Direct Build automatic continuation, and only after
  the previous slice is completed: archive completed in Direct Build, or
  `next-slice` at `implement` in Plan or Manual. `next-slice` confirms that the
  slice is implemented and committed. Uncommitted changes stop the creation until
  you commit them. Choosing `per-slice` authorizes every local creation and switch
  in the chain; nothing is pushed.
- `No crear nada` (`none`): every branch, including the current one, stays as it is.

When a branch is pending, the publication question names its exact name and its
remote, says that the branch does not exist yet, and a `yes` authorizes the push of
that branch only. If you cancel or leave the base question unanswered, no branch is
created, the route starts on the current branch, and nothing is published, because
you authorized a push of another branch; the closing report says why. If you cancel
the route question, nothing is created. If the creation fails (for example because
the base moved since it was prepared), the route does not start and Explore asks
whether to retry, skip the branch, or stop.

If a slice's expected branch already exists, the slice resumes on it when this
conversation prepared it; otherwise you choose between reusing it and giving a
corrected name. The strategy and slice-to-branch correspondence live in the
conversation only.
Branch-base suggestions use the same short names and local/remote qualifiers as
standalone [`new-change-branch`](new-change-branch.md), while preserving exact
Git references internally.

After rounds 1 and 2 finish or are skipped (and unless you chose `Publish and stop`), choose how to continue. `Manual` hands you the
change document to paste into `/sai-plan` in a new chat. `Plan - Unattended` runs [`/sai-plan`](sai-plan.md)
for the first pending slice as a subagent of this chat: the plan coordinator starts from
the stored document and the route answers and never reads the exploration, then spec and
design run, the expert agent of the whole plan runs when `expert.plan` is
`auto`, and the plan is squashed into one local commit (plus one for `telemetry.md` when
[change telemetry](../project-settings.md#change-telemetry) is on), then it stops for your review before `/sai-build`.
A worker question that nothing in the change document, the artifacts, or the repository settles
still escalates; this chat relays it and returns your answer to the same coordinator. `Direct Build - Unattended` authorizes
implementation, the optional expert agent, retroactive specs, archive, and one final local commit
(the archived change and its change telemetry); it pushes and publishes a request only when
the set's publication answer is yes. It resolves the expert agent answer once at Start (the
`expert.build` setting, else a question with `No`, `Yes, decide the corrections`, and
`Yes, ask me before keeping them`) and runs that expert agent pass after the specs backfill and before the
archive. `Plan - Unattended` runs the plan expert agent only when `expert.plan` is `auto`,
because Explore already offered its own expert agent pass over the document. For slices, the selector repeats per slice.

When a `Plan - Unattended` slice closes, or a sliced `Manual` hand-off is printed,
and at least one other slice is still pending, you go to another chat and come back
here with `next-slice`. By then this chat's prompt cache has usually expired, so the
next slice would resume cold. `/sai-explore` keeps its own cache warm until you
return with `next-slice` or a fixed deadline passes:

- With a [`warming` setting](../project-settings.md#cache-warming) for the `agent`
  role of the active harness, it applies that interval and uses `max` as the duration, and asks nothing.
  A setting that is off (`false` or `"enabled": false`) means no warming and no question.
- Otherwise it prints a cache-lifetime notice (Claude Code: 1 hour with a Claude
  subscription, 5 minutes with pay-per-token; opencode: it depends on the provider,
  and [`/sai-context-cache-ttl-benchmark`](sai-context-cache-ttl-benchmark.md)
  measures it) and asks one picker with two questions. The interval offers
  `30 min (Recommended)`, `4 min`, and `No`; the duration offers `4h (Recommended)`,
  `2h`, and `1h`; both accept free text as a positive number with an optional unit
  (`s`, `min`, or `h`; no unit means minutes), such as `20` or `20 min`, and
  `1h30` is not accepted. `No`, or a dismissed picker, means no
  warming; an unanswered duration is `4h`. An invalid free text is asked once more
  and then ignored with a one-line note. Each wake costs two short requests, and an
  interval longer than the cache lifetime saves nothing.
- Your first answer applies to every later hand-off in the same invocation. It lives
  in the conversation only: nothing is written to a settings file or the repository.
- The wait is armed once, at the end of the hand-off. The duration is counted from
  that moment and your other messages do not extend it. `next-slice`, or a new
  `/sai-explore` in the same chat, stops it; at the deadline it ends by itself.
- The last slice, a change without slices, and a stopped, blocked, or failed Plan
  neither ask nor warm. Direct Build runs in this chat and is not affected. If the
  wait cannot be armed, one line says so and the hand-off continues unchanged.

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

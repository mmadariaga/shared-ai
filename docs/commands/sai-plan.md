# `/sai-plan`

## Command function

Plans a change in one invocation. It chains the spec segment, then the design segment, and closes with the report of both segments. The plan is `proposal.md` and `specs/` from the first segment, and from the second `design.md` (the approach decisions, the risks, and a verified test command, with no interface signatures), then the interface stubs and failing tests (the plan tests) and `tasks.md`, all written by the plan RED, which decides the interfaces in code. The design worker first writes a provisional `tasks.md` that groups the scenarios into steps, and the plan RED works one step at a time, so a long plan can hand its work to a successor worker between two steps when its context grows past `plan.redHandoffTokens` (200000 tokens by default). Until the plan RED finishes every step, `/sai-build` refuses the change and `/sai-status` points to `/sai-plan`. Each step of `tasks.md` is sized as one logical commit and cites the tests it turns green; `/sai-build` still makes one local commit. The design worker is released when it delivers, and no worker waits idle after its delivery. The plan tests fail by design, so the continuous integration of the draft request stays red until the build runs.

## Flags and behavior modifiers

- A change document from [`/sai-explore`](sai-explore.md), pasted or passed as `--document-file <path> --document-hash <sha256>`, which is what `sai-state block --export` produces. A pasted document runs from its opening `# <title>` line to the end of the message: put the options before it, because everything after the title is document text.
- A change name, alone or with your feedback. The change does not have to exist yet: the spec segment plans from what you write, from what the change already holds, and from the repository, and asks you when that is not enough to know what the change must do.
- Feedback: after a change name, an issue URL, or a document reference, write your corrections inline or on the following lines, with no delimiter. Both segments receive them verbatim, and an explicit correction wins over the document and the existing artifacts on the points it names. A flag that your feedback only mentions (`please also document --publish`) is text, never an answer.
- A backlog issue URL (GitHub, GitLab, or Azure DevOps): `/sai-plan <issue-url>` imports the issue when its Maturity is `Ready to propose`, checks its references against the working tree, composes the change document with `change-document.js`, and plans it. Any other Maturity, a closed issue, a parent issue with slices, an absent change name, a failed read, or a missing or unchecked reference stops the run before anything is written, with the reason. The import asks nothing. An issue that is not ready stays with [`/sai-explore`](sai-explore.md) `<issue-url>`.
- `--publish [yes|no|draft]`: answers the publication question below in advance. A bare `--publish` (at the end, before another option, or before the change name or URL when that comes next) is `yes`, and `draft` does the same as `yes` because the plan's request is always a draft; `no` publishes nothing. Any other value after the input, or a second `--publish`, ends the run before anything is written.
- `--expert [no|auto|ask]`: answers the expert agent question below in advance. A bare `--expert` at the end or before another option is `auto`; any other value, or a second `--expert`, ends the run before anything is written with `Cannot start /sai-plan: --expert takes no, auto or ask.`
- `--unattended`: runs the whole command with no question. The publication answer, when no flag, recorded answer, or `yes`/`no` setting gives one, is a draft request; the expert answer, when unset, is `auto`; an `ask` from a setting or a recorded answer is applied as `auto`. `--unattended` with `--expert ask` is refused before anything is written. From an issue URL, a feature branch that carries the issue id is kept, and from any other branch the change branch is created; when it cannot be created, the run stops before planning. The issue is never assigned. Any other input stays on the current branch. On the default branch or a detached HEAD nothing is pushed or published. An escalation, new or left pending by an earlier run, stops the run, keeps the work, and publishes nothing; run the command without the flag to answer it. The closing report lists each default applied. A copied command that ends in `(--unattended)` runs attended, as if the word were absent; removing both parentheses gives the flag. A half-removed parenthesis, `(--unattended` or `--unattended)`, ends the run before anything is written with a message that names both valid forms.

Without a usable input the run ends, writing nothing, with `Cannot start /sai-plan: pass a backlog issue URL, a pasted change document, --document-file with --document-hash, or a change name.` A URL is never read as a change name. A retired `--block-file` or `--block-hash` argument ends the run, writing nothing, with `Cannot start /sai-plan: the "Ready to Propose" block is a retired format; …`: crystallize the change again as a change document.

## In detail

When the input carries a document that names a `Blocked by:` issue which is not delivered, the command asks before the start round whether to start anyway; `--unattended` stops instead, and nothing is created. For a fresh change, the command offers to create and switch to a local change branch, for an issue URL, a pasted document, or a document file alike. The branch question comes with its base and, when the type cannot be derived, the type. It skips that question on a detached HEAD. For an issue URL it also asks whether to assign the issue to you, naming the authenticated account and the current assignees. Answering yes replaces any assignees shown; no or cancellation leaves them unchanged. If you are already the sole assignee, there is no assignment question. All these start-up questions, with the expert and publication questions when no flag or setting answers them, come in one round after the input and its document check, before any worker starts. An unsuccessful assignment is reported and planning continues. A branch that cannot be created after answer yes stops the run before any worker starts, with the error, and publishes nothing; a branch that cannot be prepared at all (for example during an unfinished merge) is left out of the round, with its cause reported. Feedback after the URL does not change this flow; an interrupted run taken up by a new invocation does not ask the questions it already recorded.

The spec segment writes the domain terms it resolves into the glossary, `docs/glossary/` with its index `0000-INDEX.md` and one file per domain context. The first term write migrates an old root `GLOSSARY.md` into that structure. The closing report's glossary block lists the new, redefined, and pending terms, the created contexts, the resolved conflicts, and a failed migration. No question is asked: you review the terms in the pull request. When the glossary has uncommitted changes at the start, or git ignores `docs/glossary/`, the run writes no term and lists them as pending.

Run one `/sai-plan` per change at a time: a second concurrent invocation would recover the same run and share it.

The command resolves the expert and publication choices before any worker starts. The publication choice is whether to publish a **draft PR/MR** of the plan
on GitHub, GitLab or Azure DevOps when the run ends, through [`/to-pr`](to-pr.md). It asks
after its input checks pass, including the spec segment's document validation, and it names
the current branch and any proposed branch, the current remote (or that none is configured), the repository and base
when resolved (or why the destination cannot be resolved), and the request state: a new
request is created as a draft, and an open request of the branch is updated and keeps its
draft or ready state. The answer comes from, in this order, the `--publish [yes|no|draft]` argument
(a bare `--publish` is `yes`, and `draft` is normalized to `yes`),
the answer a resumed run already recorded, the [`pr.publishAfterRun`](../project-settings.md#plan-publication-answer)
setting when it reads `yes` or `no`, and then the question; the first value found wins and
nothing later is asked. Before a fresh positive answer is used or the question is shown, one
read-only lookup captures the exact destination and holds it through the reply; a prior
negative decision needs no lookup, and a recorded choice reuses only its matching saved
evidence, never a freshly inferred target. If only the question could supply an answer and HEAD is detached,
the command skips the question and records no answer. A recorded choice does not authorize
publication to a different target, and a changed or unverifiable target skips publication
with its reason.

With `no`, nothing is published and nothing is asked again. With `yes`, the answer is the
authorization for exactly three operations on the current branch, and nothing asks you again:
one local commit of the plan documents (the exact files `plan-query` lists, including ignored
files, `proposal.md`, `design.md`, `tasks.md`, `.openspec.yaml`, and the specifications; the design segment's stub and test commits are ordinary commits of the branch, carried by the push; unrelated staging and work stay
untouched, and ordinary planning still never force-adds ignored files), a push without force,
and the creation or update of the request. The run publishes after its last local commit, the
telemetry commit included, and prints the verified request URL or the reason nothing was
published. A run that fails, stops, or ends on an unanswered escalation publishes nothing,
whatever the answer. On the default branch or a detached HEAD, with no provider or remote, a
failed authentication, a rejected push (never retried with force), or a branch whose request
was merged or closed (never reopened), publication is skipped with its reason and the run still
counts as completed. All committed branch changes enter the request: it need not be
documents-only. Implementation uses this same branch and request later; the plan never marks the
request ready, and [`/sai-build`](sai-build.md) marks an open draft request ready only when it holds its own `yes` answer, while a `draft` answer creates or keeps a draft. An unattended run publishes without a final look at the request text; you
accept that when you answer `yes` or `draft`.

Every invocation runs the spec segment, then the design segment, then the plan stage, in the same session, with no approval between segments. Invoking the command approves the specs.

The expert choice comes from `--expert [no|auto|ask]` (bare means `auto`), the recovered run's answer, `expert.plan`, then the Start question. With `no`, the plan RED validates the integrated plan after any write-back, including the applicable whole-solution compile. A successful plan commits directly unless it inherited owned temporary commits. Under every answer, the final plan commit also carries the root `SAI_LEARNINGS.md` with its pending change, one made before the run included, unless git ignores the file. With `auto` or `ask`, Plan makes one temporary checkpoint if needed, then the expert corrects the whole draft within scope. A fresh design worker gives one reasoned review of those corrections, and the expert responds once if it objects. The expert validates the result and may correct verification failures in up to three rounds.

`auto` decides silently. In `ask` mode, if corrections remain after successful verification, Plan asks once whether to keep or revert the set, with a recommendation and reason. A revert is verified again. Failed verification or a dismissed decision leaves the plan uncommitted as a final plan, keeps any temporary checkpoints and working edits, and does not publish. Successful expert-enabled runs consolidate only the run's owned temporary commits; unrelated work stays out.

Both segments run unattended. Plan answers worker questions from the source material and records assumptions; a question that would change the artifacts and has no grounded answer is escalated through the native picker. The workers run the applicable checks and Plan verifies their evidence. Plan RED runs only for steps with scenarios; its expected assertion failures and regression guards are checked before write-back. Segments make no commits or publication.

What the change already holds is input, never a reason to skip a segment: complete, partial, or left by an interrupted run, each segment's worker keeps what is correct, completes what is missing, and applies your feedback, and it reports that nothing needed a change when that is so. Running `/sai-plan {change-name}` again on a finished plan therefore re-checks it, and with feedback revises it. When the spec segment fails, is stopped, or is blocked, the design segment does not start. A new invocation on a recoverable run keeps its original base, dirty baseline, temporary commits, and answers, and runs both segments again. A context compaction inside one invocation resumes where it was. If the run directory is missing or foreign to this harness, or the run's owning worktree does not match or cannot be verified, the command reports the cause and stops before dispatch.

With `experimental.changeTelemetry` on, the command records the run's cost in `telemetry.md` in the change folder at its close, and invoking it pre-authorizes one more local commit for that file; see [change telemetry](../project-settings.md#change-telemetry).

The design segment reuses the research the spec segment did: the spec worker's explorers save their reports in a run-scoped research directory, the spec worker records only its exceptions in an annotations file, and design reads those annotations first and researches only its own gaps. If the research directory cannot be opened or a saved report is unusable, the command reports it at close and design does the research it still needs.

`status` gives the state and warnings, least important first; a tool gap that an agent named during the run is a warning, even when it changes no result. `Next step` gives any decision and the PR link or, on local completion, the branch, commit and optional `/to-pr` command. Detached HEAD or no new commit is stated explicitly. A completed plan suggests reviewing `openspec/changes/{change-name}/` and running `/sai-build {change-name} (--unattended)` in a new chat, one command ending in the inert `(--unattended)` marker (one sentence says that removing both parentheses makes the run unattended and that it then publishes a request ready for review by default), before the final `Plan ok: <action>.` or `Plan ok with warnings: <action>.` line. Build resolves its own options. Failed, stopped and unanswered runs publish nothing, give the cause before warnings and end with `Plan stopped: <recovery action>.` without a Build hint.

Completion and fresh pre-dispatch document rejection clean up owned run directories; other stops retain diagnostic files, and a pending escalation can be resumed.

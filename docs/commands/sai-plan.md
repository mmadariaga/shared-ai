# `/sai-plan`

## Command function

Plans a change in one invocation. It chains the spec segment, then the design segment, and closes with the report of both segments. The plan is `proposal.md` and `specs/` from the first segment, and `design.md`, `tasks.md`, and the interface stubs and failing tests of the whole change (the plan tests, written by the plan RED) from the second. The plan tests fail by design, so the continuous integration of the draft request stays red until the build runs.

## Flags and behavior modifiers

- A change document from [`/sai-explore`](sai-explore.md), pasted or passed as `--document-file <path> --document-hash <sha256>`, which is what `sai-state block --export` produces. A pasted document runs from its opening `# <title>` line to the end of the message: put the options before it, because everything after the title is document text.
- A change name, alone or with your feedback. The change does not have to exist yet: the spec segment plans from what you write, from what the change already holds, and from the repository, and asks you when that is not enough to know what the change must do.
- Feedback: after a change name, an issue URL, or a document reference, write your corrections inline or on the following lines, with no delimiter. Both segments receive them verbatim, and an explicit correction wins over the document and the existing artifacts on the points it names. A flag that your feedback only mentions (`please also document --publish`) is text, never an answer.
- A backlog issue URL (GitHub, GitLab, or Azure DevOps): `/sai-plan <issue-url>` imports the issue when its Maturity is `Ready to propose`, checks its references against the working tree, composes the change document with `change-document.js`, and plans it. Any other Maturity, a closed issue, a parent issue with slices, an absent change name, a failed read, or a missing or unchecked reference stops the run before anything is written, with the reason. The import asks nothing. An issue that is not ready stays with [`/sai-explore`](sai-explore.md) `<issue-url>`.
- `--publish [yes|no|draft]`: answers the publication question below in advance. A bare `--publish` (at the end, before another option, or before the change name or URL when that comes next) is `yes`, and `draft` does the same as `yes` because the plan's request is always a draft; `no` publishes nothing. Any other value after the input, or a second `--publish`, ends the run before anything is written.
- `--expert [no|auto|ask]`: answers the expert agent question below in advance. A bare `--expert` at the end or before another option is `auto`; any other value, or a second `--expert`, ends the run before anything is written with `Cannot start /sai-plan: --expert takes no, auto or ask.`

Without a usable input the run ends, writing nothing, with `Cannot start /sai-plan: pass a backlog issue URL, a pasted change document, --document-file with --document-hash, or a change name.` A URL is never read as a change name.

## In detail

For a fresh run imported from an issue URL, the command first offers to create and switch to a local change branch. It skips that question on a detached HEAD. Separately, it asks whether to assign the issue to you, naming the authenticated account and the current assignees. Answering yes replaces any assignees shown; no or cancellation leaves them unchanged. If you are already the sole assignee, there is no assignment question. An unsuccessful branch or assignment operation is reported and planning continues. These questions follow the import checks and come before the spec segment validates the document for dispatch. Feedback after the URL does not change this flow; an interrupted run taken up by a new invocation skips both questions.

The command resolves the expert and publication choices before any worker starts. The publication choice is whether to publish a **draft PR/MR** of the plan
on GitHub, GitLab or Azure DevOps when the run ends, through [`/to-pr`](to-pr.md). It asks
after its input checks pass, including the spec segment's document validation, and it names
the current branch, its remote (or that none is configured), the repository and base
when resolved, and the request state: a new
request is created as a draft, and an open request of the branch is updated and keeps its
draft or ready state. The answer comes from, in this order, the `--publish [yes|no|draft]` argument
(a bare `--publish` is `yes`, and `draft` is normalized to `yes`),
the answer a resumed run already recorded, the [`pr.publishAfterRun`](../project-settings.md#plan-publication-answer)
setting when it reads `yes` or `no`, and then the question; the first value found wins and
nothing later is asked. If only the question could supply an answer and HEAD is detached,
the command skips the question and records no answer. A recorded choice does not authorize
publication to a different target.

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

The command also asks, at the same moment and only when no earlier source answered it, whether the expert should finish the draft plan. The answer comes from `--expert [no|auto|ask]` (a bare flag is `auto`), the answer a resumed run recorded, the `expert.plan` project setting, and then one question with `No`, `Yes, decide the corrections`, and `Yes, ask me before keeping them`. A `no` answer creates no worker and changes nothing. With `auto` or `ask`, one `sai-expert-worker` takes the whole draft after both segments and corrects defects within the approved scope before the final commit: the specifications, the design, and the plan tests together. Its changes go to the design worker as one list. The design worker accepts or rejects each change with a reason, for at most three feedback rounds; the expert's last version stands, and with `ask` a disagreement left after the third round is asked once. The plan is committed as a temporary commit before the expert agent pass and as a temporary commit after it when the expert changed anything, and the temporary commits are squashed into one final commit after the final verification passes (the mechanical checks, the plan test acceptance, and the whole-solution compile). A failed verification after the expert's last round stops the run with its temporary commits kept. The closing report lists the kept and discarded findings with one reason each, and the findings that carried no correction. A missing or failed worker report costs one line and the run continues as after `no`. The expert's model is a `setup` choice, not a card detail.

Both segments run unattended. A worker question that the document, your feedback, the change's artifacts, or the repository answers is answered by the command and recorded as an assumption with its source; a question that none of them answers and whose answer would change the artifacts is escalated to you through the native picker. Each segment runs its mechanical checks (`openspec validate`, the delta-header check, the cited-path check, and in design the file-manifest check), runs no review round of its own, and leaves its paths on disk for the plan stage, which makes the only commits of the run. Findings of the expert agent still open after the third feedback round do not stop the run, and the closing report lists them. The segments publish nothing; the run publishes only with the `yes` answer.

What the change already holds is input, never a reason to skip a segment: complete, partial, or left by an interrupted run, each segment's worker keeps what is correct, completes what is missing, and applies your feedback, and it reports that nothing needed a change when that is so. Running `/sai-plan {change-name}` again on a finished plan therefore re-checks it, and with feedback revises it. When the spec segment fails, is stopped, or is blocked, the design segment does not start. A new invocation on a recoverable run keeps its original base, dirty baseline, temporary commits, and answers, and runs both segments again. A context compaction inside one invocation resumes where it was. If the run directory is missing or foreign to this harness, or the run's owning worktree does not match or cannot be verified, the command reports the cause and stops before dispatch.

With `experimental.changeTelemetry` on, the command records the run's cost in `telemetry.md` in the change folder at its close, and invoking it pre-authorizes one more local commit for that file; see [change telemetry](../project-settings.md#change-telemetry).

The design segment reuses the research the spec segment did: the spec worker's explorers save their reports in a run-scoped research directory, the spec worker records only its exceptions in an annotations file, and design reads those annotations first and researches only its own gaps. If the research directory cannot be opened or a saved report is unusable, the command reports it at close and design does the research it still needs.

The assumptions and the findings left open are reported once, in the closing report, and are not written to the repository. When both segments ended normally, the planning report closes with `Plan done in openspec/changes/{change-name}/. Review it and run /sai-build {change-name} <build-publish> in a new chat when ready.`, where `<build-publish>` is `--publish no` when the setting says `no`, and the bare `--publish` otherwise. The value is decided by `pr.publishAfterRun`: `no` gives `--publish no`, and `yes`, `ask`, or an absent value gives the bare `--publish` as a recommendation. A publication that was answered `yes` runs before this line and prints its outcome with the reports. Otherwise the command prints the reports so far and ends without the closing line, and publishes nothing.

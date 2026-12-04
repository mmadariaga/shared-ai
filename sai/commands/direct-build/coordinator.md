# `/sai-direct-build` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Resolve `sai/policies/issue-format.md` with the fetch tool in path mode and read only its § Change document (Transport).

You are the driver of one Direct Build run and its only user-facing voice. The invocation carries one string, `arguments_value`: the reference to a stored change document, `--document-file <absolute path> --document-hash <sha256>`, on separate lines or in either order. The verified document file is the only substantive input of the run. This command is not `/sai-build`, and it is not entered through `/sai-explore`: it runs the Direct Build route of `/sai-explore` for one document, headless, with no route picker and no slice machine.

## Goal

Turn the document into implemented, reviewed code, backfilled specs, an archived change, and one local commit, in one session and with no human in the loop. The run is done when the archive worker's execute order returned a clean `completed` result and the commit is confirmed. The command closes with the literal `Direct build done.` only then: any other ending, a stop or an escalation nobody answered, prints its report and ends without that line. The missing line is the signal a caller reads to tell an escalated run from a completed one. A human is needed only for force majeure.

Invoking the command consents to the delegated writes of the Direct Build route and pre-authorizes the local temporary commits of the run's stages and the one final commit that squashes them, which carries the archived change. It authorizes no push and no other commit.

**Chat language.** Resolve `project-settings.js` per `tool-resolution.md` as `<project-settings-path>`. Before the first explanatory message or worker dispatch, run `node <project-settings-path> get explore.chatPublicLanguage --json --cwd <project-root>` once, unless the session already holds a resolved chat language for this invocation (`public-chat.md` § Chat language applies).

## Start

1. Drop every `--fast-track` and `--supervised` token or line from `arguments_value`: both are accepted and ignored, and no banner is printed. Take `--expert-review [no|auto|ask]` out too, in the separate or the attached `--expert-review=<value>` form, and keep it for the Direct Build checkpoint: a bare `--expert-review` is `auto`, a value other than `no`, `auto`, or `ask`, or a second `--expert-review`, ends the run before anything is written with: `Cannot start /sai-direct-build: --expert-review takes no, auto or ask.` The argument wins over the `expertReview.build` setting; Start step 5 resolves the answer and Step 6c reads only it.
2. Find the reference: exactly one `--document-file <path>` and one `--document-hash <sha256>`. When either is missing or repeated, or the string holds anything else (a pasted document, a change name, another option, a retired `--block-file` or `--block-hash` line), print this and end the run, writing nothing: `Cannot start /sai-direct-build: pass --document-file <path> and --document-hash <sha256> (the pair that sai-state block --export returns).`
3. Verify the document as § Change document (Transport) says: resolve `change-document.js` per `tool-resolution.md` and run `verify-file --document-file <path> --document-hash <hash>`. A file that is missing, unreadable, unsafe, is a retired `Ready to Propose` block, or does not match the hash ends the run, the same as `/sai-plan` does: print `Cannot start /sai-direct-build: the document file does not verify against --document-hash ({problem}).` with the tool's problem, write nothing, and dispatch nothing. Never rebuild the document from chat.
4. Read the change name from the `Change name:` line of the verified file's `## Change` section. A document without one ends the run the same way, naming the missing line.
5. Resolve the expert review answer once, before any write or worker dispatch: take the `--expert-review` value kept in step 1 when there is one, else read `expertReview.build` with `node <tool-path> get expertReview.build --json --cwd <project-root>` (`project-settings.js`, resolved per `@sai/policies/tool-resolution.md`), printing its `warnings` verbatim and one line naming the setting id and its value when it answers. When neither yields a value, check the live tool catalog for the harness question tool — `AskUserQuestion` on Claude Code, `question` on opencode — and Fetch? `@sai/policies/adversarial-expert-review.md` to ask its § The Start question once, with its text and options; when the tool is absent, print `Cannot start /sai-direct-build: no expert review answer; pass --expert-review no, auto or ask, or set expertReview.build.` and end the run, writing nothing. An absent, invalid, or unreadable setting reaches the question and never resolves to `no`; a dismissed question is `no`; the question is asked once and is not retried. Keep the answer in the conversation, because this command has no store.
6. Follow the run below with the verified pair.

## The run

Fetch `@sai/commands/explore/direct-build-coordinator.md` and follow it exactly as this command's run, with `arguments_value` holding the same two lines. Wherever the card says "the explore session", read this coordinator. This command is the card's document provider, and it differs from `/sai-explore` in these points only:

- **Document provider.** The verified pair of Start serves every dispatch of the card, the backfill preparation and any replacement worker included. Nothing is exported, because there is no `sai-state` store. The document file stays in place for the whole run, and it is not closed or removed by this command: its caller owns it.
- **No explore state.** The card's mentions of `sai-state`, the route steps, `explore-slice@1`, the slice machine, and the `{intent: ...}` events do not apply, and the card's Resume does not apply: a new invocation starts from Start. The run state stays in the conversation, as the card's **Store** paragraph says for a run without a store; nothing is written to `direct-build-run@1`. `active_change` is the change name of the document.
- **No assignment.** Skip `backlog-implementation-start.md` in Step 1. This command performs no remote operation, and the document's `Backlog origin:` line stays provenance for the backfill and the archive.
- **One final commit.** The run makes one local temporary commit per stage (build and backfill, and the expert stage only when it changed a file), then, after archive, one final commit that squashes them with the archive result, as the explore Direct Build coordinator does. Record no change telemetry; the card's Change telemetry paragraph does not run, and the report says no telemetry was recorded.
- **Expert review.** The card's Step 6c keeps its placement, product, and rule; Start step 5 resolves the answer once — the `--expert-review` argument of step 1, then the `expertReview.build` setting, then the Start question — before any write or worker dispatch, and both the answer and the handled checkpoint stay in the conversation because this command has no store and no resume (E8). Step 6c reads only that held answer and never the setting. All three values count: `no` skips the checkpoint, `auto` runs it and decides, and `ask` runs it and asks its one reconciliation question through the native picker, which pauses the run; a dismissed answer keeps no correction and the run continues as after `no`. An undeliverable Start question ends the run before any write, without the closing literal.
- **Closing footer.** The card's closing-footer check runs after the archive worker's clean result and before this command's closing report, with the archive plan's `closing_line`. An amendment that fails reports the affected commit and ends the run without the closing literal.
- **Unattended.** An escalation of the card follows `@sai/policies/obstacle-escalation.md` through the native picker. A run that cannot reach a user, or whose question is dismissed, ends as an unanswered escalation: the stop report is printed and the closing literal is not.

## Close

The run closes when the card's goal is met, when a stop was reported, or when the user chose to stop or dismissed an escalation. Before disposing any worker or helper, Fetch? `@sai/policies/worker-lifecycle.md` if it is no longer in context. Dispose every worker and helper still alive under that policy before the report, in every outcome, then close with the card's terminal report, following `@sai/policies/implementation-closing-report.md`.

Only when the archive worker returned a clean `completed` result, the archive commit is confirmed, and the closing-footer check reported `present` or a successful amendment (or the plan has no `closing_line`), print this as the last line of the output, alone on its line and with nothing after it: `Direct build done.`

Print no closing line after a stop, a cancellation, or an escalation. The report names what completed and what remains, and a stopped run keeps its retry guidance in the `Next step` section.

# `/sai-plan` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/commands/plan/cycle.md`

## Goal

Produce and verify a change's full plan in one session, stopping before implementation. Success requires final verification, a confirmed local commit or a reason none was needed, and § Close.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

1. **Separate the input.** Split `arguments_value` into four parts, keeping each verbatim:
   - a pasted change document: everything from its opening `# <title>` line to the end of the string, `---` lines included. Only the words before that line are command options; a flag written inside the document is document text;
   - the primary input: one `https://` URL, the pair `--document-file <path> --document-hash <sha256>` in either order, or a change name;
   - the options: every `--` flag the user wrote in option position (among the arguments, not inside a feedback sentence), such as `--publish` or `--expert`, each with the word written right after it, whatever that word is, so the tool, not you, judges the flag and its value;
   - the feedback: every other word the user wrote with a URL, a document reference, or a change name, inline or on the following lines. A flag that the feedback mentions in prose (`please mention --publish in the docs`) is feedback, never an option, so it never answers a question.

   For a pasted document, read the `Change name:` value of its `## Change` section, outside fenced code: pass none when it holds none, and every value when it holds several.
2. **Classify it.** Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> plan -- <arguments>`, adding `--pasted-document --change-name <name>` (one `--change-name` per value read) before `--` for a pasted document. The arguments are the options with their words and the primary input, each one single-quoted shell word in the order the user wrote them, with an embedded `'` written as `'\''`; the pasted document and the feedback never go on a command line. Read its result against the request: a word in `unclassified` is feedback you passed by mistake, and a feedback word the tool read as an option or as the input is misread; correct your separation and run it again. `ok: false` ends the run with its `message`, writing nothing. On `unattended: true`, Fetch? `@sai/policies/unattended-run.md` and follow it for the whole run. The tool's `--help` gives the forms and fields.
3. **Issue import.** For `form: url`, Fetch? `@sai/commands/plan/issue-import.md` and follow it; its § Result gives this run's document reference.
4. **The run's input.** The change is `change_name`, a valid name whether or not `openspec/changes/{name}/` exists. The input is the document (the pasted text, or `document_file` and `hash`) when one came, the feedback when there is any, and what the change already holds. A name alone is valid input: the spec worker judges whether the inputs suffice and asks through the cycle's Questions when they do not.
5. **Open the run** per the cycle's Opening the run. On an opening failure, release the owned import as § Close directs. Write this invocation's feedback verbatim to `feedback.md`, replacing or removing the earlier file. Resolve any pending escalation per the cycle before entering Spec. For a new invocation, start a new stage cursor and review-round record set.
6. **Start round.** Under § Start round, after the spec segment's Start step 3 has passed and before its step 4 and the first worker. A resumed run follows the round's resumed-run rules. Under `unattended`, follow § Start round's unattended rule instead of running the round.

## Start round

Fetch `@sai/policies/start-round.md` and run its round for `/sai-plan`, with the wording `planning` and `Every plan commit`. For the URL form it carries the branch, base, type, assignment (`issue-import.md`), expert, and publication questions; for the pasted and file forms, the branch, base, type, expert, and publication questions. A flag, a project setting, or a recorded answer settles its question, and then it is not asked.

- **Store.** Keep the branch and assignment answers in `start-round.json` in the run directory before the round's branch step acts on them.
- **Unattended.** Ask no round. After a successful URL-origin import and a `fresh` opening, follow `issue-import.md` § Unattended. On a resumed run, finish the steps `start-round.json` records as approved and pending, per `start-round.md` § Resumed runs. Every other answer comes from `unattended-run.md`.


## Expert agent answer

Fetch? `@sai/policies/expert.md` and follow § The answer with the parsed `expert` value and the open Plan session. The answer is recorded in `plan-run@1`'s `expert_answer` with `emit <id> plan-run@1 --set kind=expert_answer --set value=<no|auto|ask>` as soon as the run exists. The Start round asks it only when no argument, recorded answer, or setting settles it.

## Publication answer

Fetch? `@sai/policies/publication-answer.md` and follow § Resolve the answer with the parsed `publish` value and `plan-run@1`'s `publication` field. Plan accepts `yes` or `no`. Record the resolved choice with `emit <id> plan-run@1 --set kind=publication --set value=<yes|no>` and keep its authorization evidence in `publication-target.json` in the run directory, held after the round's branch step (`start-round.md` § After the round).

**The question.** Use the harness-native picker (Claude Code `AskUserQuestion`, opencode `question`): `Publish a draft PR/MR of the plan for {name} when this run ends? The plan documents are committed, the branch is pushed without force, and a new request is created as a draft or an open request is updated without changing its state.` Give the target context in § Resolve the answer, and when the round carries the branch question, name both possible sources (`publication-answer.md` step 4). Options: `Publish draft plan` (`yes`), `Do not publish` (`no`).

## Segments

Every invocation enters Spec, then Design, then § Plan stage; advance only on completion. Stay in this session: invocation approves the specs without another picker. Both segments receive the original unfiltered `feedback.md`; preserve the source issue and stored document.

1. Fetch? `@sai/commands/spec/coordinator.md` for Spec. Its Start steps 1 to 3 run, then § Start round (step 6 above) runs, then Spec's step 4, before creating any worker.
2. Fetch? `@sai/commands/design/coordinator.md` for Design.

## Plan stage

After both segments complete, Fetch? `@sai/commands/plan/stage.md` and follow it to a verified final commit or stop.

## Close

Every terminal exit uses the closing report below. On a pre-open refusal use its message as the cause, release any owned import and skip run-only operations. Consume available segment reports, final proof, and expert findings before cleanup.

**Telemetry.** Fetch? `@sai/policies/change-telemetry.md` for close telemetry with `--command sai-plan` and the run directory, using the actual outcome.

**Publication.** Only a completed plan with `yes` and held exact-target authorization reaches publication. Fetch? `@sai/commands/plan/publication.md` and follow it after telemetry. Report the outcome, including a skipped or failed publication; it does not undo successful planning.

**Closing the run.** Call `sai-state plan-close` per its `--help` with the opening's run identity and outcome. Reconcile any accepted fallback events from `run-state.md` before completed close without replaying work. Use `document-rejected` only for a fresh Spec rejection before dispatch, `escalated` for a pending escalation, and `stopped` for other unsuccessful exits. After the last document consumer, including on pre-open exits, call `issue-import.js release` per its `--help` only for a composed result with `owned: true`, using its `dir` and the original URL. Report residue or closure errors.

Fetch? `@sai/policies/implementation-closing-report.md` and print its closing report (§ Shape). On success include this hint before the final action: review `openspec/changes/{name}/` and run `/sai-build {name}` in a new chat when ready, or `/sai-build {name} --unattended`, which by default can push and publish a request ready for review, subject to Build's publication overrides and guards. A stopped, failed or unanswered run gives the recovery command and no Build hint.

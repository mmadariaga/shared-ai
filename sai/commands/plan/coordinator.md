# `/sai-plan` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/cache-warming.md`
Fetch `@sai/commands/plan/cycle.md`

## Goal

Produce and verify a change's full plan in one session, stopping before implementation. Success requires final verification, a confirmed local commit or a reason none was needed, and § Close.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

1. **Separate the input.** Split `arguments_value` into four parts, keeping each verbatim:
   - a pasted change document: everything from its opening `# <title>` line to the end of the string, `---` lines included. Only the words before that line are command options; a flag written inside the document is document text;
   - the primary input: one `https://` URL, the pair `--document-file <path> --document-hash <sha256>` in either order, or a change name;
   - the options: every `--publish` or `--expert` the user wrote in option position (among the arguments, not inside a feedback sentence), each with the word written right after it, whatever that word is, so the tool, not you, judges the value;
   - the feedback: every other word the user wrote with a URL, a document reference, or a change name, inline or on the following lines. A flag that the feedback mentions in prose (`please mention --publish in the docs`) is feedback, never an option, so it never answers a question.

   A `Ready to Propose` block (a `## Ready to Propose` heading, a `--block-file` or `--block-hash` line) is a retired format: print that it is retired and that the change must be crystallized again as a change document, and end the run, writing nothing. For a pasted document, read the `Change name:` value of its `## Change` section, outside fenced code: pass none when it holds none, and every value when it holds several.
2. **Classify it.** Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> plan -- <arguments>`, adding `--pasted-document --change-name <name>` (one `--change-name` per value read) before `--` for a pasted document. The arguments are the options with their words and the primary input, each one single-quoted shell word in the order the user wrote them, with an embedded `'` written as `'\''`; the pasted document and the feedback never go on a command line. Read its result against the request: a word in `unclassified` is feedback you passed by mistake, and a feedback word the tool read as an option or as the input is misread; correct your separation and run it again. `ok: false` ends the run with its `message`, writing nothing. The tool's `--help` gives the forms and fields.
3. **Issue import.** For `form: url`, Fetch? `@sai/commands/plan/issue-import.md` and follow it. It ends the run on a refusal, or it returns `change_name`, `document_file`, and `hash`, which this run uses exactly as a `form: reference` result. The run keeps the URL as its origin for step 6 and the feedback as the user wrote it.
4. **The run's input.** The change is `change_name`, a valid name whether or not `openspec/changes/{name}/` exists. The input is the document (the pasted text, or `document_file` and `hash`) when one came, the feedback when there is any, and what the change already holds. A name alone is valid input: the spec worker judges whether the inputs suffice and asks through the cycle's Questions when they do not.
5. **Open the run** per the cycle's Opening the run. On an opening failure, release the owned import as § Close directs. Write this invocation's feedback verbatim to `feedback.md`, replacing or removing the earlier file. Resolve any pending escalation per the cycle before entering Spec. For a new invocation, start a new stage cursor and review-round record set; keep the run's original base, dirty baseline, answers and confirmed commits.
6. **Start-up questions.** After a successful URL-origin import and a `fresh` opening, ask `issue-import.md` § Start-up questions before the publication answer and before dispatch. URL origin includes an import with feedback.

## Expert agent answer

After the input checks, at the same point as § Publication answer, Fetch? `@sai/policies/expert.md` and follow § The answer with the parsed `expert` value and the open Plan session.

## Publication answer

After Start step 6 and the spec coordinator's document validation, before its first worker, Fetch? `@sai/policies/publication-answer.md` and follow § Resolve the answer with the parsed `publish` value and `plan-run@1`'s `publication` field. Plan accepts `yes` or `no`. Record the resolved choice with `emit <id> plan-run@1 --set kind=publication --set value=<yes|no>` and keep its authorization evidence in `publication-target.json` in the run directory.

A `yes` authorizes only the plan-document commit, non-force branch push, and creation or update of one request on the held target, per `plan/publication.md`. A new request is a draft; an open request keeps its draft or ready state.

**The question.** Use the harness-native picker (Claude Code `AskUserQuestion`, opencode `question`): `Publish a draft PR/MR of the plan for {name} when this run ends? Branch {branch}, remote {remote}. The plan documents are committed, the branch is pushed without force, and a new request is created as a draft or an open request is updated without changing its state.` Options: `Publish draft plan` (`yes`), `Do not publish` (`no`).

## Segments

Every invocation enters Spec, then Design, then § Plan stage; advance only on completion. Compaction resumes pending work per the cycle. Stay in this session: invocation approves the specs without another picker. Both segments receive the original unfiltered `feedback.md`; preserve the source issue and stored document.

1. Fetch? `@sai/commands/spec/coordinator.md` for Spec. Resolve the Start answers after its Start step 4, before creating any worker.
2. Fetch? `@sai/commands/design/coordinator.md` for Design. Use the cycle's Research hand-over.

## Plan stage

After both segments complete, Fetch? `@sai/commands/plan/stage.md` and follow it to a verified final commit or stop.

## Close

Consume the segment reports, final proof, and expert findings before cleanup.

**Telemetry.** Fetch? `@sai/policies/change-telemetry.md` for close telemetry with `--command sai-plan` and the run directory, using the actual outcome. Record it before publication and cleanup.

**Publication.** Only a completed plan with `yes` and held exact-target authorization reaches publication. Fetch? `@sai/commands/plan/publication.md` and follow it after telemetry. Report the outcome, including a skipped or failed publication; it does not undo successful planning.

**Closing the run.** After disposing workers at their last use, call `sai-state plan-close` per its `--help` with the opening's run identity and outcome. Reconcile any accepted fallback events from `run-state.md` before completed close without replaying work. Use `document-rejected` only for a fresh Spec rejection before dispatch, `escalated` for a pending escalation, and `stopped` for other unsuccessful exits. After the last document consumer, including on pre-open exits, call `issue-import.js release` per its `--help` only for a composed result with `owned: true`, using its `dir` and the original URL. Report residue or closure errors.

Print one concise report: changed or unchanged artifacts, verification and expected RED, material assumptions, warnings, skips, scope observations, research notices, expert outcome and unresolved findings, local commits or retained recovery work, and publication as applicable. A stopped, failed or unanswered run has no Build hint. On success end with: ``Plan done in openspec/changes/{name}/. Review it and run `/sai-build {name}` in a new chat when ready.``

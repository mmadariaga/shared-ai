# `/sai-direct-build` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/chat-language.md` and apply it before the first explanatory message or worker dispatch.

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Take one crystallized change document (pasted, stored, or imported from an issue) and run the Direct Build card on it, with the start-up and publication answers of `/sai-plan`. Done when § Close prints its last line, `Direct build ok: …` or `Direct build ok with warnings: …`, or the run ends with its stopped report.

## Start

1. **Separate the input.** A pasted change document runs from its opening `# <title>` line to the end of `arguments_value`, `---` lines and embedded flags included. Keep every word before that line as `<arguments>`, or every word of `arguments_value` when there is no paste. Preserve order, unknown and retired flags, extra words and additional inputs so the tool can reject them.

   For a pasted document, read the `Change name:` value of its `## Change` section, outside fenced code: pass none when it holds none, and every value when it holds several.
2. **Classify it.** Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> direct-build -- <arguments>`, adding `--pasted-document` and one `--change-name <name>` per value read before `--` for a pasted document. Single-quote each shell word, writing an embedded `'` as `'\''`; the pasted document never goes on a command line. `ok: false` ends the run with its `message`: nothing is written and nothing is dispatched, and the document is never rebuilt from chat. Keep `form`, `change_name`, `publish`, and `expert`; for `url` keep the URL and take the name from the import.
3. **Document reference.** By `form`:
   - `reference`: the tool verified `document_file` against `hash`; keep both.
   - `url`: Fetch? `@sai/commands/plan/issue-import.md` and follow § Import and § Result with `--command direct-build`; keep `change_name`, `document_file`, `hash`, and the owned `dir` to release at § Close. Step 5 handles its questions.
   - `pasted`: run `node <reports-path> open --note "open the document directory" --harness <claude|opencode>` (`subagent-reports.js`, resolved per `tool-resolution.md`), write the pasted document verbatim to `<dir>/document.md` with the native file-write tool, and run `node <document-path> hash --document-file <dir>/document.md` (`change-document.js`). Keep `<dir>/document.md` as `document_file` and the printed hash as `hash`; `<dir>` is released at § Close.
4. **Validate the document** before dispatch for `reference` and `pasted`. Run `node <document-path> check --document-file <document_file>` (`change-document.js`). For structurally valid input with `judgment.pending` lines, Fetch? `@sai/policies/block-hygiene-judgment.md`, judge them per `@sai/policies/change-document-format.md` § Acceptance and rerun `check` with `--verdicts-file <path>`. Proceed only on `"dispatchable": true` with the same hash and change name. Otherwise report the cause, release any owned directory per § Close and stop. On every form, an existing `openspec/changes/{change_name}/` folder never blocks the run: it can be the half-finished run of this change, which continues as a restart does.
5. **Start-up questions.** Only for `form: url`, after a successful import, ask `issue-import.md` § Start-up questions (branch, then assignment) with the wording of `/sai-direct-build`, before the answers below. A pasted document and the file-and-hash pair ask neither question.
6. **Expert agent answer.** Keep the `expert` value of step 2 when it holds one. Otherwise `prepare` reads the `expert.build` setting and answers `needs: expert-question` when it is absent or invalid, and the run card's Start 3b asks its question (which also covers a missing picker). Keep the answer in the conversation, because this command has no store.
7. **Publication answer.** Fetch? `@sai/policies/publication-answer.md` and follow § Resolve the answer with the `publish` value of step 2 and no recorded choice, then § Hold the authorization. This command accepts `yes` or `no`. **The question.** Use the harness-native picker (Claude Code `AskUserQuestion`, opencode `question`): `Publish a PR/MR of the build for {name} when this run ends? The final commit stays local, the branch is pushed without force, and a new request is created for review or an open request is updated.` Give the target context that § Resolve the answer names. Options: `Publish request` (`yes`), `Do not publish` (`no`). Keep `{choice, authorized_target}` in the conversation.

## The run

Fetch `@sai/commands/direct-build/run.md` and follow it exactly as this command's run, with the verified pair as its document provider and `change_name` as the change name. Use its § Facade with the document pair and `--run-dir`. Pass a held answer to `prepare` as `--expert <answer>`. Carry `--run-dir <run_dir>` on `launch`, on both backfill calls, and on retries of any call: it holds this attempt's completed references. Omit it on a fresh `prepare`, including a restart. Under `ask`, a dismissed reconciliation question keeps no expert correction, and the run continues as after `no`.

## Close

The run closes as the run card's § Close says. Before its terminal report:

1. **Publication.** After the final commit and its closing footer are confirmed, a held `yes` with a non-null `authorized_target` reaches publication: Fetch? `@sai/commands/build/publication.md` and follow it with the change name, the plan's `closing_line`, the held `authorized_target`, and `publish_pr_as_draft: false`; the recorded answer is its held confirmation, so nothing is asked. Only `yes` authorizes the non-force push and the creation or update of the request, at the approved destination and after the final commit; a stopped or failed run, an escalation left unanswered, and a `no` answer publish nothing. The final local commit is made whatever the answer. A failed or skipped publication is reported and never turns a completed run into a stop.
2. **Release.** After the last consumer of the document, release what this command opened: for `form: url`, `issue-import.js release` per its `--help` with the owned `dir`, `--harness`, and the original URL; for `form: pasted`, close the document directory with `subagent-reports.js close --dir <dir>`. Leave the file of the `reference` form in place: its caller owns it. Report residue or a closing error in one line.

For every terminal stop, even before loading the run card, Fetch? `@sai/policies/implementation-closing-report.md` and use the refusal or interruption as the cause. On completion supply the publication result to the run card: request URL and state, any confirmed push and the reason for an incomplete or skipped `yes` publication.

Only when the archive worker returned a clean `completed` result, the archive commit is confirmed, and the closing-footer check reported `present` or a successful amendment (or the plan has no `closing_line`), end the output with the closing line of `implementation-closing-report.md` § Shape, alone on its line and with nothing after it: `Direct build ok: <action>.`, or `Direct build ok with warnings: <action>.` when a warning is known. A caller reads a line that starts with `Direct build ok` as a completed run.

After a stop, a cancellation, or an escalation that is dismissed or cannot be delivered, end with `Direct build stopped: <recovery action>.` instead. The report names what completed and what remains, and a stopped run keeps its retry guidance in the `Next step` section.

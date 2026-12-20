# `/sai-direct-build` coordinator

Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@sai/policies/tool-resolution.md`
Fetch `@sai/policies/chat-language.md` and apply it before the first explanatory message or worker dispatch.

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Verify one stored change document and run the Direct Build card on it, headless. Done when § Close prints `Direct build done.` or the run ends with its stop report.

## Start

1. Resolve `sai/tools/invocation.js` per `tool-resolution.md` and run `node <tool-path> direct-build -- <arguments>`, passing each word of `arguments_value` as its own single-quoted shell word, in order, with an embedded `'` written as `'\''`. `ok: false` ends the run with its `message`: nothing is written and nothing is dispatched, and the document is never rebuilt from chat. Keep `document_file`, `hash`, `change_name`, and `expert`.
2. Keep the expert agent answer: the `expert` value of step 1 when it holds one. Otherwise `prepare` reads the `expert.build` setting and answers `needs: expert-question` when it is absent or invalid, and the card's Start 3b asks its question (which also covers a missing picker). Keep the answer in the conversation, because this command has no store.

## The run

Fetch `@sai/commands/explore/direct-build-coordinator.md` and follow it exactly as this command's run, with Start's verified pair as its document provider and `change_name` as the change name. Use § Facade without `--session`: no export, event, or assignment. Pass a held answer to `prepare` as `--expert <answer>`. Carry `--run-dir <run_dir>` on `launch`, on both backfill calls, and on retries of any call: it holds this attempt's completed references. Omit it on a fresh `prepare`, including a restart. Under `ask`, a dismissed reconciliation question keeps no expert correction, and the run continues as after `no`.

## Close

The caller owns the document file: leave it in place. The report states that no change telemetry was recorded.

Only when the archive worker returned a clean `completed` result, the archive commit is confirmed, and the closing-footer check reported `present` or a successful amendment (or the plan has no `closing_line`), print this as the last line of the output, alone on its line and with nothing after it: `Direct build done.` The missing line is the signal a caller reads to tell an escalated run from a completed one.

Print no closing line after a stop, a cancellation, or an escalation that is dismissed or cannot be delivered. The report names what completed and what remains, and a stopped run keeps its retry guidance in the `Next step` section.

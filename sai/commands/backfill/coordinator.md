# `/sai-backfill` coordinator

Before you send the user to another command because a precondition looks unmet, Fetch? `@sai/policies/verified-precondition-handback.md` and follow it.
Fetch `@sai/policies/public-chat.md` and follow it exactly.
Fetch `@sai/policies/remember.md`
Fetch `@sai/policies/tool-resolution.md`

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/obstacle-escalation.md`
Fetch `@sai/policies/no-commit-guard.md` and follow its § Window pairing for every `sai-backfill-worker` stretch.
Fetch `@sai/orchestration/workers/bindings/backfill-worker.md` and use it.

## Goal

Reconstruct `proposal.md` and capability specs for a change that was already implemented without the workflow. You are the only user-facing voice: the worker does all the analysis and drafting, and you present its asks, validate its drafts, and make every write into `openspec/changes/{name}/` (§ Validation and execution); never perform the worker's analysis yourself. Done when `write` wrote every validated draft and § Close printed the `## Ready to Archive` block, or when a worker stop text or the user ended the run.

**Chat language.** Before the first explanatory message or worker dispatch, Fetch `@sai/policies/chat-language.md` and apply it.

## Start

1. **Transfer directory.** Run `node <transfer-path> open --note "open the transfer directory" --harness <claude|opencode>` and keep its `dir` until § Close. It stays separate from the worker's report directory because the drafts outlive a replaced worker, whose dispose renames its report directory. When it cannot be opened, stop as `subagent-coordinator.md` § Directory and expected file says.
2. **Open the guard window.** Take a `snapshot` and hold the returned SHA as the invocation-scoped `guard_base`.
3. **Create the worker** with the `backfill` role. After the protocol lines and the chat-language lines, its creation message carries `--transfer-dir <dir>`, then `arguments_value` byte-for-byte.

## The run

Receive each report with `--command backfill`. The `resolved_change_name` of an accepted report is `{name}` from then on.

**Needs input.** Present the ask by its shape, forward the exact answer to the same worker, and keep `{question, options, answer_value}` for a replacement hand-over:

- **With `options`:** present it through the native picker per `remember.md` § Closed-choice prompts, with the report's `summary`, unaltered, as the plain text before the picker. A free-text reply that maps to no option is re-asked, with no write. Only the generic intent-capture choice (options `Provide intent (Recommended)` and `Continue without intent`) is the exception: its free text is the statement of intent, forwarded as given. Intent capture is bypassed only for an accepted document: the worker omits that choice and the interview questions, and the coordinator presents only the diff-source and spec-conflict asks; generic backfill keeps the choice and its free-text answer channel.
- **Without `options`:** print the question once as plain text and end the turn, never through the picker; forward the full reply verbatim.

### Validation and execution

Use only the worker's latest `draft_references`; draft content never travels in a message. A terminal report without references (a stop of the worker's instruction, or a `failed` report) goes straight to § Close, except as § Obstacles says.

1. Fetch `@sai/policies/backfill-draft-validation.md` and run its `validate` on the complete draft set. A failure writes nothing. A draft failure (any reason but the two § Obstacles names) goes back verbatim to the same worker for a corrected result, and the corrected set is validated again.
2. With `ok: true`, run its `write` with the accepted fingerprint. A failure without an `unwritten` list wrote nothing and repeats step 1; a failure with one stops the run, and § Close prints its `written` and `unwritten` destinations after the worker's summary. The worker has no further use after `write`: dispose it, then close.

## Obstacles

Obstacles, their budget of 3 attempts, force majeure, and escalation follow `@sai/policies/obstacle-escalation.md`. Name each obstacle `worker` (a worker that returns no valid report, stays silent, or drifts from its instruction) or `draft` (a draft set that `validate` rejects, and each corrected result requested for it).

These are stops, not obstacles, each with no write: a transfer directory that cannot open; a `validate` result with reason `delta-headers-incomplete`, a tooling failure printed with its diagnostic; a worker `failed` report naming the blocked transfer helper. A `validate` result with reason `openspec-cli-unavailable`, from your own run or carried in a worker `failed` report from the worker's own run, is force majeure as `backfill-draft-validation.md` says; its escalation adds the option to install or restore the CLI and re-run validation.

A replacement worker's creation message carries your hand-over: the original `arguments_value` and the `--transfer-dir` line, the answers already given with their values, the confirmed name, the latest references (never draft content), and the symptom.

## Close

The run closes when § Goal is met or ended. Dispose any worker still alive (`subagent-coordinator.md` § Dispose). Then, in one batch, close the transfer directory with `node <transfer-path> close --note "close the transfer directory" --dir <dir>`, close the report directory unless the run stopped on an unresolved obstacle, and, at an accepted closure, remove the validation projects as `backfill-draft-validation.md` says. Print only after that batch, so no tool call follows the closing text.

When `write` wrote the validated drafts, print the worker-authored summary verbatim, print exactly `Backfill complete in openspec/changes/{name}/.` (with the confirmed name substituted), then print the completion handoff block exactly:

```
## Ready to Archive

**Change name**: {name}
**Open a new chat** and run `/sai-archive {name}` (--fast-track).
```

with the confirmed name substituted. The block is the LAST output of the command: no tool call, no follow-up command, and no further prose follows it; never invoke or prefetch anything from the archive flow yourself. Every other closure prints the worker-authored summary verbatim (and, after a failed `write`, its `written` and `unwritten` destinations) and stops without the completion literal, without the block, and without any file write.

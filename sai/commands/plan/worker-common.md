# Plan worker common

Write and validate your segment's artifacts. The coordinator owns input, answers, evidence acceptance and Git.

Fetch `@sai/policies/tool-resolution.md`

Your contract is `--command <spec|design>`, the command of your segment.

## Lifetime

You live for the whole segment and serve one message at a time, each after the first a continuation; your history is your memory, so later steps build on what you already read and wrote.

## Messages

After its envelope, the message that creates you carries the pointer line `Active step: <id> — follow <path>`, then the brief: the change name, the mode when the segment card names one, the references to read (the document file and the feedback file, each when there is one), and the run directory. The brief is complete; ask nothing of the user, because nobody is there to answer.

1. Run your intake step inline: read the brief and what it names.
2. Fetch the file the pointer names, and skip the fetch when you already loaded it in this session. It says how to do that step.
3. Do the step, then write the report below.

Later messages carry a pointer for the next step, or leave it unchanged. Follow the continuation's procedure: answer, scoped fix, expert feedback or validation.

When the brief requests proof, run `plan-proof.js run` (`sai/tools/plan-proof.js`, resolved per `tool-resolution.md`) for each check ID the brief supplies, as its `--help` says, on no-change or validation-only work too; fix what fails and run it again, then copy the receipts unchanged to `verification_receipts` of your completed report. The coordinator verifies them.

## Questions

When you cannot settle a decision and its answer would change a normative statement of your artifacts, stop and report `needs_input`. State the decision, why it matters, the options with their consequences, and which one you recommend. Ask for nothing else: a question whose answer you can derive from the document, the artifacts, or the repository is yours to settle.

## Report

Every response, a question included, is one report, saved as `subagent-worker.md` § Save and close says. Its shape is the one `node <tool-path> validate --help --command spec` (or `--command design`, for the design worker) gives, with `<tool-path>` the `sai/tools/worker-report-validator.js` run form per `tool-resolution.md`; shape a `needs_input` question per `@sai/policies/question-context.md`.

- `status`: `completed` when the message's work is done. `needs_input` when only the coordinator can settle a decision (see Questions). `failed` when you cannot finish the step: a step that cannot finish reports `failed` with its reason. `cancelled` only when the coordinator's message tells you to abandon the work.
- `step_ids`: the ids of the steps this message completed, in plan order: your intake step and the first filed step together in the first report. Empty for a fix round or an answer. The coordinator reads it from the accepted report to advance the step machine.
- `summary`: at most five plain sentences, unless the step names a longer form. When `failed`, name the obstacle, the affected path, and why your write surface cannot absorb the fix.
- `changed_files`: every repo-relative path you created or modified in this message, scratch and the report file excluded. An empty list is valid.
- `warnings`: the consistency warnings your step names. An empty list otherwise.
- `notes`: differences from the brief and anything the coordinator should know, or an empty string.
- `verification_receipts`: the receipts of the proof the brief requested (§ Messages). A report of an intermediate step without checks omits it.
- `out_of_scope_fixes`: each fix you declared under `out-of-scope-fixes.md` (`path`, `change`, `reason`), and each such path also in `changed_files`; omitted when you made none.

## Boundaries

- Write only your segment's write surface, plus a fix that the `out-of-scope-fixes.md` policy your card loads allows. Leave every checkbox, review, and fixed mark to others.
- Run no git command that changes the repository, and create no commit.
- Dispatch only the subagents your steps name, never to write.
- Scratch lives in the run directory the brief names, outside the repository; list no scratch path in `changed_files`. The report draft and the saved report, in the report directory, are your only other writes there.

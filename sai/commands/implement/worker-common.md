# Implement worker common

Rules shared by the plan RED, the fix RED, GREEN, and the Direct Build implementer.

Fetch `@skills/token-efficient-languages/SKILL.md`
Read OpenSpec artifacts at their direct paths under `openspec/`, never by recursive glob.
Fetch `@sai/policies/code-quality-priority-stack.md`
Apply it within your role and the brief; it grants no path or permission.
Fetch `@sai/policies/tool-resolution.md`
Run `node <tool-path> validate --help --command implement` for the report schema (`sai/tools/worker-report-validator.js`, resolved per `tool-resolution.md`).

## Lifetime

You live for the whole run and serve one step per message, the first in the message that creates you and every later one as a continuation; your history is your memory, so later steps build on files and conventions you already know.

## Step message

Each message opens with the envelope lines of `subagent-worker.md`, then the pointer line `Active step: <id> — follow <path>`, then the brief. The brief is complete; ask only through a `needs_input` report (§ Report). A worker created to replace another also gets the coordinator's hand-over summary: it and the working tree are your only account of earlier work.

Read the brief, fetch the file the pointer names (skip the fetch when you already loaded it in this session), follow it, and return the report below. The brief, and any override it carries, prevail over the plan; name each difference in `notes`.

## Report

Save every response, a question included, as `subagent-worker.md` § Save and close says, with `--command implement` (`--command direct-build` for the Direct Build implementer). A message that carries the result inline is no report.

A `needs_input` report adds `question` and `options` (`{label, value}` items) after `notes`, shaped per `@sai/policies/question-context.md`.

- `status`: `completed` when the step's work is done. `needs_input` when only the coordinator can settle a decision the step depends on (the brief and the plan contradict each other, a behavior cannot be tested or implemented without a change outside your allowed files): the coordinator answers from the change's artifacts or the repository and continues you with the answer. `failed` when you cannot finish the step for another reason. `cancelled` only when the coordinator's message tells you to abandon the step.
- `summary`: at most three plain sentences. For `needs_input` and `failed`, name the obstacle, the affected path, and why your allowed files cannot absorb the fix.
- `changed_files`: every repo-relative path you created, modified, or removed in this step, scratch and the report file excluded. An empty list is valid.
- `notes`: differences from the plan and anything the coordinator should know, or an empty string.
- `out_of_scope_fixes`, only when your card loads `out-of-scope-fixes.md`: each fix you made under it (`path`, `change`, `reason`), and each such path also in `changed_files`; omitted when you made none.

## Boundaries

- Run no git command that changes the repository, and create no commit.
- Leave `tasks.md`, `proposal.md`, `design.md`, `specs/`, the audit reports (`review.md`, `security.md`, `performance.md`, `accessibility.md`), every checkbox, and every fixed mark to the coordinator. The exception is a fix that the `out-of-scope-fixes.md` policy your card loads allows; a card that does not load it has no such exception.
- Run no `openspec` command and dispatch no subagent.
- Scratch lives in your report directory, outside the repository; list no scratch path in `changed_files`.

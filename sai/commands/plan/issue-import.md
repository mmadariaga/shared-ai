# Issue URL import

Import a backlog issue as a verified change document without
asking questions or modifying the repository or the provider.

Done when `issue-import.js plan` returns `status: composed`.
Otherwise report the refusal and stop.

## Import

Resolve `sai/tools/issue-import.js` per `tool-resolution.md` and run `node <issue-import-path> plan --reference '<url>' --harness <claude|opencode> --cwd <project-root>`; no model composes or copies the issue text.

Print `display_lines` verbatim, one line each. If the output is unreadable, report the failure and stop.

## Result

`status: composed` returns `change_name`, `document_file`, and `hash`: the run's document reference, passed on as they are, with the URL kept as the run's origin and the user's feedback and flag answers kept apart. Keep its owned `dir` for release under `coordinator.md` § Close. Any other status ends the run before dispatch; the tool handles any directory it already opened.

## Start-up questions

Use Claude Code's `AskUserQuestion` or opencode's `question`, with the same text and options on both. Each answer authorizes only its own action; a cancelled or missing answer counts as the negative option.

- **Branch.** Read the current branch with `git symbolic-ref --quiet --short HEAD`. On a detached HEAD, skip this question and say in one line that no branch is created because HEAD is detached. Otherwise ask: `Create and switch to a local change branch for {name} before planning? Current branch {branch}. Every plan commit and the publication question use the new branch.` Options: `Create and switch branch` (`yes`) and `Keep current branch` (`no`). On `yes`, invoke the installed `new-change-branch` skill with the change name. Only on verified success write the exact `sha` returned by `create` to the run's `base.txt`; on failure, report the cause in one line and continue.
- **Assignment.** Run `to-backlog.js inspect-assignment` (resolved per `tool-resolution.md`) with a request `{provider, reference: <url>}` from the import result. If `actor` is the sole assignee, silently retain `keep` with no write. Otherwise ask: `Assign issue {url} to {actor}? Current assignees: {assignees, or none}.` When occupied, add `Yes replaces the listed assignees with {actor}.` Options: `Yes`, `No`. `Yes` authorizes `assign` when empty or `replace` of the displayed assignees; `No`, cancellation or no answer means `skip` with no write. For a positive answer, run `to-backlog.js apply-assignment` with `answer` `assign` (`expected_assignees: []`) or `replace` (the displayed assignees), and the displayed `actor` as `expected_actor`; it rechecks the issue, actor, and assignees, writes only on a match, and verifies. On `ask`, ask this question again with the returned actor and assignees, which become the expected values, before any write; any other outcome than `started` is a failure. Any failure of the inspection or the assignment is reported in one line and planning continues.

Fetch? `@skills/safe-operations/SKILL.md` before an approved assignment write if the skill has not been loaded.

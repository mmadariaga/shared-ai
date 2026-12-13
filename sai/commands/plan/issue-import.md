# Issue URL import

Import a backlog issue as a verified change document without
asking questions or modifying the repository or the provider.

Done when `issue-import.js plan` returns `status: composed`.
Otherwise report the refusal and stop.

## Import

Resolve `sai/tools/issue-import.js` per `@sai/policies/tool-resolution.md` and run `node <issue-import-path> plan --reference '<url>' --harness <claude|opencode> --cwd <project-root>`. The tool detects the issue, reads it, refuses one that is not ready, composes and verifies the change document in a transfer directory it opens, and prints one JSON object; no model composes or copies the issue text.

Print `display_lines` verbatim, one line each. If the output is unreadable, report the failure and stop.

## Result

`status: composed` returns `change_name`, `document_file`, and `hash`: the run's document reference, passed on as they are, with the URL kept as the run's origin and the user's feedback and flag answers kept apart. `dir` is the import's own transfer directory; it stays open until the last consumer of the document has finished, and `coordinator.md` § Close closes it. Any other status ends the run before any worker starts, and the tool has already removed the directory it opened.

## Start-up questions

Use Claude Code's `AskUserQuestion` or opencode's `question`, with the same text and options on both. Each answer authorizes only its own action; a cancelled or missing answer counts as the negative option.

- **Branch.** Read the current branch with `git symbolic-ref --quiet --short HEAD`. On a detached HEAD, skip this question and say in one line that no branch is created because HEAD is detached. Otherwise ask: `Create and switch to a local change branch for {name} before planning? Current branch {branch}. Every plan commit and the publication question use the new branch.` Options: `Create and switch branch` (`yes`) and `Keep current branch` (`no`). On `yes`, invoke the installed `new-change-branch` skill with the change name. Only on verified success write the exact `sha` returned by `create` to the run's `base.txt`. On cancellation leave the base alone; on failure leave it alone, report the cause in one line, and continue.
- **Assignment.** Inspect the imported issue with the single-issue `inspect-assignment` capability of the installed `to-backlog` registry, resolved per `tool-resolution.md`. If inspection fails, report its cause and continue. If `actor` is the sole assignee, silently retain `keep` with no write. Otherwise ask: `Assign issue {url} to {actor}? Current assignees: {assignees, or none}.` When occupied, add `Yes replaces the listed assignees with {actor}.` Options: `Yes`, `No`. `Yes` authorizes `assign` when empty or `replace` of the displayed assignees; `No`, cancellation or no answer means `skip` with no write. For a positive answer, Fetch? `@sai/policies/backlog-implementation-start.md` and apply § Advance approval to this issue, actor, and assignee set, including verification. On identity, actor, or assignee conflict, re-inspect and ask this contextual question again before any write. Any other failure (unavailable, rejected, uncertain, or unverified operation) is reported in one line and planning continues.

Fetch? `@skills/safe-operations/SKILL.md` before an approved assignment write if the skill has not been loaded.

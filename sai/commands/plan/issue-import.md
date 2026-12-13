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

Asked only on the URL path of a standalone fresh run (never on a resumed run), after the import succeeds and after the run opens (`coordinator.md` Start step 6), and before the publication answer and the first worker. Through Claude Code's `AskUserQuestion` or opencode's `question`, with the same text and options on both. Each answer authorizes only its own action; a cancelled or missing answer counts as the negative option.

- **Branch.** Read the current branch with `git symbolic-ref --quiet --short HEAD`. On a detached HEAD, skip this question and say in one line that no branch is created because HEAD is detached. Otherwise ask: `Create and switch to a local change branch for {name} before planning? Current branch {branch}. Every plan commit and the publication question use the new branch.` Options: `Create and switch branch` (`yes`) and `Keep current branch` (`no`). On `yes`, invoke the installed `new-change-branch` skill with the change name before the spec segment starts. When it fails, print its cause in one line and continue on the current branch. When it succeeds, `coordinator.md` Start step 6 rewrites `base.txt`.
- **Assignment.** Resolve the imported issue read-only with the `inspect-assignment` capability of `skills/universal/to-backlog/providers/registry.json`, resolved per `tool-resolution.md`. When the inspection fails, print its cause in one line, ask nothing, and continue with nothing assigned. When its `actor` is the only assignee, record `keep` with nothing assigned, and ask nothing. Otherwise ask: `Should issue {url} be assigned when planning starts? Current assignees: {assignees, or none}. Nothing is assigned until you answer.` Options: `Assign to {actor}` (`assign`, only when the issue has no assignees), `Keep current responsibility` (`keep`, only when the issue has assignees), `Replace with {actor}` (`replace`, only when the issue has assignees), and `Skip assignment` (`skip`). `assign` and `replace` run before the spec segment starts, as Fetch? `@sai/policies/backlog-implementation-start.md` § Advance approval directs, conflict included: a changed identity or responsibility asks this question again with the current assignees and waits, as the caller's own question that policy allows. Any other failure (the call cannot run, or the result is `rejected`, `uncertain`, or not `verified`) prints its cause in one line, and planning continues with the assignment left as the provider reports it: only implementation waits for a verified assignment.

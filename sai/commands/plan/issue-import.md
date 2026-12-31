# Issue URL import

Import a backlog issue as a verified change document without
asking questions or modifying the repository or the provider. `/sai-plan` and `/sai-direct-build` share this file: the **caller** is the command that loaded it, and where the text differs, the caller's wording is the one marked for it.

Done when `issue-import.js plan` returns `status: composed`.
Otherwise report the refusal and stop.

## Import

Resolve `sai/tools/issue-import.js` per `tool-resolution.md` and run `node <issue-import-path> plan --reference '<url>' --harness <claude|opencode> --cwd <project-root>`, adding `--command direct-build` when the caller is `/sai-direct-build` so that every refusal line names that command; no model composes or copies the issue text.

Print `display_lines` verbatim, one line each. If the output is unreadable, report the failure and stop.

## Result

`status: composed` returns `change_name`, `document_file`, and `hash`: the run's document reference, passed on as they are, with the URL kept as the run's origin and the user's feedback and flag answers kept apart. Keep its owned `dir` for release under the caller's § Close (`coordinator.md` of the caller's folder). Any other status ends the run before dispatch, with no start-up question; the tool handles any directory it already opened.

## Start-up questions

The branch and assignment questions are no longer asked here. The caller's Start round asks them with every other start-up question of the run: `@sai/policies/start-round.md`, which defines the assignment question's gathering, text, and answers, and the apply order.

Assignment write rules that the round's `Yes` answer relies on: run `to-backlog.js apply-assignment` with `answer` `assign` (`expected_assignees: []`) or `replace` (the assignees the round displayed), and the displayed `actor` as `expected_actor`; it rechecks the issue, actor, and assignees, writes only on a match, and verifies. On `ask`, ask the assignment question again with the returned actor and assignees, which become the expected values, before any write; any other outcome than `started` is a failure. A failure is reported in one line and the run continues.

Fetch? `@skills/safe-operations/SKILL.md` before an approved assignment write if the skill has not been loaded.

## Unattended

With `--unattended` on `/sai-plan` or `/sai-direct-build`, no start-up question is asked, and the caller applies this section with its own branch rule.

- **Branch, `/sai-plan`.** When the current branch is a change branch whose name has the form `<type>/<id>_<name>`, with `<id>` the issue number from the URL, keep it. Otherwise create the change branch from the current branch with the installed `new-change-branch` skill, supplying every answer from the run: the change name, the issue id, the base that `unattended-run.md` § Start check returns, and the type the change document implies, or `feat` when it implies none. That check runs before the creation, and also on a kept branch. On success write the returned `sha` to `base.txt`, as `start-round.md` § After the round does. A detached HEAD creates no branch and publishes nothing. A creation that fails, including a name another branch already holds, stops the run before any worker starts and names the cause.
- **Branch, `/sai-direct-build`.** Keep a current change branch `<type>/<name>` or `<type>/<id>_<name>` (`<type>` one of `feat`, `fix`, `docs`, `chore`), with or without the issue id; otherwise create it as for `/sai-plan`. A failed creation stops the run before any agent starts.
- **Assignment.** Leave the issue's assignees as they are, for both callers: no inspection and no write.

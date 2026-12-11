# Issue URL import

`coordinator.md` Start step 2 loads this file only when the cleaned `arguments_value` is exactly one `https://` URL. The import is unattended: it starts no route and writes nothing to the repository. The branch and assignment questions are not asked here: `coordinator.md` Start step 5 asks them after a successful import. Its only writes go to one directory that `transfer.js open` returns. Every refusal ends the run before any worker starts, with the message named below, and changes nothing at the provider.

Resolve the tools per `@sai/policies/tool-resolution.md`, naming each subpath twice in one call: `sai/tools/issue-import.js` and `sai/tools/transfer.js`. The registry is `skills/from-backlog/providers/registry.json`, resolved in path mode the same way. Write every structured input as a file with the harness-native write tool, never through a pipe or a heredoc.

## Steps

1. **Directory.** Run `node <transfer-path> open --note "open the issue import directory" --harness <claude|opencode>` and keep its `dir` for the rest of the import.
2. **Request.** Write `{"reference": "<url>"}` to `<dir>/request.json`.
3. **Import.** Run `node <issue-import-path> plan <registry> --input-file <dir>/request.json --dir <dir>`. The script detects, reads, checks the issue, composes the change document, and verifies it. It prints one JSON object on stdout, and no model composes or copies the issue text.
4. **Outcome.** Read `status`:
   - `composed`: print each line of `warnings` and `notices` verbatim, one line each. The import succeeds.
   - any other status (`refused`): print each line of `warnings` and `notices` verbatim, one line each, then the refusal. When the result carries `cause`, name it in one line before the refusal. The refusal is its `message`, shown as is. For `violations`, list each one with its line number, problem, and detail. In subagent mode the refusal is the `summary` of the `failed` report.
   - unreadable output or a non-zero exit with `status: error`: name its `message` as the refusal.

## Refusal messages

The script produces these messages, and each ends the run:

- A reference that is not an issue (`not-issue`, `detect-failed`): `Cannot start /sai-plan: pass a change document (paste it, or use --document-file and --document-hash), or the name of a change that already has proposal.md and specs/.` A `detect-failed` result names its `cause` first, and the URL never becomes a change name.
- An incomplete or failed read (`read-failed` and any other read status): the tool's `message` (missing credentials, a missing issue, or an incomplete response).
- `closed`: `Cannot start /sai-plan: issue {url} is closed.`
- `parent`: `Cannot start /sai-plan: issue {url} is a parent issue. Child issues: {children}. Each slice is planned on its own.`
- `not-ready`: `Cannot start /sai-plan: issue {url} reads Maturity "{maturity}", not "Ready to propose". Run /sai-explore {url} to mature it.` The script writes `no Maturity` when the issue has no Maturity.
- `no-change-name`: `Cannot start /sai-plan: issue {url} names no change. Add a Change name line, then run /sai-plan {url} again.`
- `missing-references`: `Cannot start /sai-plan: referenced symbols are missing from the project: {ref (section), ...}.`
- `unchecked-references`: `Cannot start /sai-plan: {n} symbols could not be checked, because git could not search the working tree.`
- `document-invalid`: the composed document failed its structural check; its `violations` are listed.

## Result

The import succeeds with the composed document at `document_file` (`<dir>/document.md`) and its `hash`. `coordinator.md` Start step 2 then continues as if the arguments were `--document-file <dir>/document.md --document-hash <hash>`, with the `--publish`, `--build-publish`, and `--expert-review` values it already took out. Start step 3 decides the segments from the `change_name` the result carries. The directory stays open because the spec segment validates the document from it again.

## Start-up questions

Asked only on the URL path of a standalone fresh run (never in subagent mode or on a resumed run), after the import succeeds and after the run opens (`coordinator.md` Start step 5), and before the publication answer and the first worker. Through Claude Code's `AskUserQuestion` or opencode's `question`, with the same text and options on both. Each answer authorizes only its own action; a cancelled or missing answer counts as the negative option.

- **Branch.** Read the current branch with `git symbolic-ref --quiet --short HEAD`. On a detached HEAD, skip this question and say in one line that no branch is created because HEAD is detached. Otherwise ask: `Create and switch to a local change branch for {name} before planning? Current branch {branch}. Every plan commit and the publication question use the new branch.` Options: `Create and switch branch` (`yes`) and `Keep current branch` (`no`). On `yes`, invoke the installed `new-change-branch` skill with the change name before the spec segment starts. When it fails, print its cause in one line and continue on the current branch. When it succeeds, `coordinator.md` Start step 5 rewrites `base.txt`.
- **Assignment.** Resolve the imported issue read-only with the `inspect-assignment` capability of `skills/universal/to-backlog/providers/registry.json`, resolved per `tool-resolution.md`. When the inspection fails, print its cause in one line, ask nothing, and continue with nothing assigned. When its `actor` is the only assignee, record `keep` with nothing assigned, and ask nothing. Otherwise ask: `Should issue {url} be assigned when planning starts? Current assignees: {assignees, or none}. Nothing is assigned until you answer.` Options: `Assign to {actor}` (`assign`, only when the issue has no assignees), `Keep current responsibility` (`keep`, only when the issue has assignees), `Replace with {actor}` (`replace`, only when the issue has assignees), and `Skip assignment` (`skip`). `assign` and `replace` run before the spec segment starts, as Fetch? `@sai/policies/backlog-implementation-start.md` § Advance approval directs, conflict included: a changed identity or responsibility asks this question again with the current assignees and waits, as the caller's own question that policy allows. Any other failure (the call cannot run, or the result is `rejected`, `uncertain`, or not `verified`) prints its cause in one line, and planning continues with the assignment left as the provider reports it: only implementation waits for a verified assignment.

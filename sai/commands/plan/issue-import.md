# Issue URL import

`coordinator.md` Start step 2 loads this file only when the cleaned `arguments_value` is exactly one `https://` URL. The import is unattended: it asks nothing, starts no route, and writes nothing to the repository. Its only writes go to one directory that `transfer.js open` returns. Every refusal ends the run before any worker starts, with the message named below, and changes nothing at the provider.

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

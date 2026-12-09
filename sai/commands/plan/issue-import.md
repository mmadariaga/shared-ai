# Issue URL import

`coordinator.md` Start step 2 loads this file only when the cleaned `arguments_value` is exactly one `https://` URL. The import is unattended: it asks nothing, starts no route, and writes nothing to the repository. Its only writes go to one directory that `transfer.js open` returns. Every refusal ends the run before any worker starts, with the message named below, and changes nothing at the provider.

Resolve the tools per `@sai/policies/tool-resolution.md`, naming each subpath twice in one call: `sai/tools/from-backlog.js`, `sai/tools/change-document.js`, `sai/tools/issue-precheck.js`, and `sai/tools/transfer.js`. The registry is `skills/from-backlog/providers/registry.json`, resolved in path mode the same way. Write every structured input as a file with the harness-native write tool, never through a pipe or a heredoc.

## Refusals

A refusal prints its message and ends the run. The message is the one of the step that refused, shown in the conversation; in subagent mode it is the `summary` of the `failed` report.

## Steps

1. **Directory.** Run `node <transfer-path> open --note "open the issue import directory" --harness <claude|opencode>` and keep its `dir` for the rest of the import.
2. **Detect.** Write `{"reference": "<url>"}` to `<dir>/request.json` and run `node <from-backlog-path> detect <registry> --input-file <dir>/request.json`. Only `verdict: issue` continues. `verdict: none`, a URL of another kind such as a pull request, or a call that cannot run or prints unreadable output refuses with `Cannot start /sai-plan: pass a change document (paste it, or use --document-file and --document-hash), or the name of a change that already has proposal.md and specs/.`, and the URL never becomes a change name. A call that cannot run or prints unreadable output also names its cause in one line before that message.
3. **Read.** Run `node <from-backlog-path> read <registry> --input-file <dir>/request.json` with the same request file. It must print `status: complete`. Any other status refuses with the tool's `message` (missing credentials, a missing issue, or an incomplete response). Print its `warnings` and `notices` verbatim, one line each. Then read `item`:
   - `item.state` is `CLOSED` (GitHub and GitLab report that value), or on Azure Boards one of `Closed`, `Done`, or `Removed`: refuse with `Cannot start /sai-plan: issue {url} is closed.`
   - `item.correspondence.role` is `parent`: refuse, listing each entry of `item.children` as a child issue, and state that each slice is planned on its own.
4. **Intake file.** Write `<dir>/issue.md` with the harness-native write tool: `# <item.title>`, one blank line, then `item.description` exactly as read.
5. **Sections.** Run `node <change-document-path> sections --origin <item.url> --input-file <dir>/issue.md`. A non-zero exit or unreadable output refuses with the tool's message. Read `ready_to_propose_form` and `maturity`:
   - `ready_to_propose_form` is not `true`: refuse with `Cannot start /sai-plan: issue {url} reads Maturity "{maturity}", not "Ready to propose". Run /sai-explore {url} to mature it.` When `maturity` is `null`, write `no Maturity` in its place.
   - Otherwise keep `change.name` (the issue's `Change name:` line), else `proposed_change_name`. Neither exists: refuse with `Cannot start /sai-plan: issue {url} names no change. Add a Change name line, then run /sai-plan {url} again.`
   - Keep `change.specs` (absent when none) and `backlog_origin` for the composition.
6. **Precheck.** Run `node <issue-precheck-path> check --input-file <dir>/issue.md --cwd <project-root>`. It prints `{checked, unchecked, missing}`; read those fields, not the exit code, and an unreadable output refuses. `missing` above zero refuses, listing each entry's `ref` and `section`, because an unattended plan has no drift check. `unchecked` above zero refuses with `Cannot start /sai-plan: {n} symbols could not be checked, because git could not search the working tree.`
7. **Compose.** Run `node <change-document-path> compose --input-file <dir>/issue.md --output-file <dir>/document.md --backlog-origin <backlog_origin.value> --change-name <name>`, adding `--specs <change.specs>` only when `change.specs` is present. When `backlog_origin.warning` is set, print it once: the imported URL stays the origin. A non-zero exit refuses and shows its violations. There is no model composition fallback.
8. **Check.** Run `node <change-document-path> check --document-file <dir>/document.md`. A structural violation (`"ok": false`) or unreadable output refuses and lists every violation with its line number, problem, and detail. Lines that `judgment.pending` flags are not judged here: the spec segment's document validation (`sai/commands/spec/coordinator.md` Start step 5) judges them and ends the run on a `violation` verdict, which is the hygiene check of this import. The `compose` output gives `hash`, the SHA-256 of the composed document.

## Result

The import succeeds with the composed document at `<dir>/document.md` and its `hash`. `coordinator.md` Start step 2 then continues as if the arguments were `--document-file <dir>/document.md --document-hash <hash>`, with the `--publish`, `--build-publish`, and `--expert-review` values it already took out. Start step 3 decides the segments from the change name the document carries. The directory stays open because the spec segment validates the document from it again.

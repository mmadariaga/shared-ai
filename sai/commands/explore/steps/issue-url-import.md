# Issue URL import

`body.md` keeps the trigger line: an invocation turn only, right after the chat-language read, and only when the cleaned request is exactly one `https://` URL. This file owns what that import does once the trigger holds.

**Invocation turn only.** A recovery load never runs the import. When the cleaned request is exactly one `https://` URL and nothing else, the import runs one deterministic script, `sai/tools/issue-import.js explore`. Other text, several URLs, a `#N`, or a path-only reference runs no import and enters as ordinary idea content.

The import is read-only: it writes only into one directory from `transfer.js open`, changes no provider, assigns nothing, and starts no route. Resolve `<issue-import-path>` and `<transfer-path>` per `@sai/policies/tool-resolution.md`, and the registry `skills/from-backlog/providers/registry.json` in path mode (name the subpath twice; the tree's root line carries its absolute path). Write every structured input as a file with the harness-native write tool, never through a pipe or a heredoc.

## Steps

1. **Directory.** Run `node <transfer-path> open --note "open the issue import directory" --harness <claude|opencode>` and keep its `dir`.
2. **Request.** Write `{"reference": "<cleaned request>"}` to `<dir>/request.json`.
3. **Import.** Print one line that announces the import of that URL, then run `node <issue-import-path> explore <registry> --input-file <dir>/request.json --dir <dir>`. The script detects the URL, reads the issue and, for a parent, each direct child, and writes the complete stored text of each source to the transfer directory. It prints one JSON object on stdout. Its `detect` is pure and local: the script's `status` alone decides, never a judgment from the URL's look.
4. **Outcome.** Read `status`:
   - `not-issue`: the URL enters as ordinary idea content. No picker is shown.
   - `detect-failed`: show its `message` in one line, then show the native picker per `@sai/policies/remember.md` with the options `retry` and `continue without import`. `continue without import` enters the URL as ordinary idea content.
   - a non-zero exit with `status: error`, or output that is not one readable JSON object: the import could not run, as a `detect` that cannot run. Show its `message`, or the unreadable output, in one line, then the native picker with the options `retry` and `continue without import`.
   - `read-failed`: print each line of `warnings` and `notices` verbatim, one line each, then show the `message` with the native picker and the options `retry` and `stop`. On `stop` the exploration stays active with no candidate idea, and the URL is not used as content.
   - `imported`: print each line of `warnings` and `notices` verbatim, one line each. When `closed` is `true`, print one line that the issue is closed. When `description_missing` is `true`, print **Description missing**. Then read every part file of every source in `sources`, in the order each `files` list gives, so the complete text of the selected issue and each of its children is in the conversation. Hand the import to the issue intake (`steps/issue-intake.md`) with the `reading` and the `intake_file` the script returned, so the intake does not read the issue again or write its own intake file.

When `imported` carries `reading: null` with `reading_error`, the intake treats it as `SECTIONS_INVALID`: it reports the error in one line and runs no fast path.

The complete text is delivered once through its files. Never re-emit the issue text in a write call, and never truncate it.

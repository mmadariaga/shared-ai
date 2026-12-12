# Issue URL import

`body.md` keeps the trigger: an invocation turn only, right after the chat-language read, and only when `arguments_value` is exactly one `https://` URL. Other text, several URLs, a `#N`, or a path-only reference runs no import and enters as ordinary idea content. The import is read-only: it changes no provider, assigns nothing, and starts no route.

## Steps

1. **Import.** Print one line that announces the import of that URL, then run `issue-import.js explore` as `node <issue-import-path> explore --reference "<url>" --harness <claude|opencode> --cwd <project-root>`, with the path resolved per `@sai/policies/tool-resolution.md`. The script detects the URL, opens its own transfer directory when the URL is an issue, reads the issue and, for a parent, each direct child, writes the complete text of each source there, and prints one JSON object. Its `status` alone decides, never a judgment from the URL's look.
2. **Outcome.** Read `status`:
   - `not-issue`: the URL enters as ordinary idea content. No picker is shown.
   - `detect-failed`, which also covers a failure of the script itself: show its `message` in one line, then the native picker per `@sai/policies/remember.md` with the options `retry` and `continue without import`. `continue without import` enters the URL as ordinary idea content.
   - Output that is not one readable JSON object: the same as `detect-failed`, with the unreadable output as the message.
   - `read-failed`: print each line of `warnings` and `notices` verbatim, one line each, then show the `message` with the native picker and the options `retry` and `stop`. On `stop` the exploration stays active with no candidate idea, and the URL is not used as content.
   - `imported`: print each line of `warnings` and `notices` verbatim, one line each; the notices already carry the closed-issue line and **Description missing**. Then read every part file of every source in `sources`, in the order each `files` list gives, so the complete text of the selected issue and each of its children is in the conversation. Hand the import to the issue intake (`steps/issue-intake.md`) with the `reading` and the `intake_file` the script returned, so the intake does not read the issue again or write its own intake file.

The complete text is delivered once through its files. Never re-emit the issue text in a write call, and never truncate it.

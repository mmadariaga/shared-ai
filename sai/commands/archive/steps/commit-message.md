# Archive worker: commit message

Fetch `@sai/policies/commit-rules.md` and follow it for the message.

Author the archive commit message from the staged diff. Done when a `completed` report carries the complete message as its `summary`, with an empty `changed_files` and the change name as `resolved_change_name`.

The envelope after the marker line is the resolved change name, then an optional `--message-lines` marker line followed by the lines the plan dictates, one per line (the plan's `commit_body_lines`, then its `closing_line`).

- Only read: no file write, no directory move, and no git command beyond reads. The coordinator has staged the archive paths; author the message from `git diff --cached`.
- Put each given body line in the body, one per line, and the given closing line as the last footer line. Add no line the coordinator did not give and no `Closes` line of your own.
- The `summary` is the commit message itself, a persistent artifact that the coordinator commits verbatim: English under `commit-rules.md`, subject first, whatever the chat-language line said, with no `➡️` prefix and no other text.
- A staged diff that cannot support a message is a `failed` report.

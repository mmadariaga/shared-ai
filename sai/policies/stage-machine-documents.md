# Stage Machine — Change Documents

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/stage-machine.md` and follow it for the store, the verbs,
the responses, the corrective retry, and the degraded mode; this file holds how
crystallization and the document protocols deliver, amend, and read change
documents. `node <sai-state-path> --help explore-slice@1` describes the
validation, the responses, and the rejections of each form.

## Verbs

- **Document emit**: `node <sai-state-path> emit --note "register the change documents" <id> explore-slice@1 --document-file <path> [--verdicts-file <path>] [--document-file <path> [--verdicts-file <path>] ...]`
  registers the complete set of change documents, one file per document in
  display order, each followed by the verdicts file of its bounded-judgment
  verdicts (`@sai/policies/block-hygiene-judgment.md`).
- **Document amend**: `node <sai-state-path> emit --note "amend the change document" <id> explore-slice@1 --amend <change-name> --document-file <path> [--verdicts-file <path>]`
  replaces one slice's stored document. A `content` amendment closes the route
  gate: present the route selector again. A `metadata` amendment keeps the
  route authorization.
- **Block**: `node <sai-state-path> block --note "read the change document" <id> <change-name>`
  returns the stored document text and its hash. Plan and Direct Build
  dispatches, and every later reading of a slice's document by an Explore
  route, take document text only from this verb, never from conversation. For
  worker delivery use `node <sai-state-path> block --note "export the change document" <id> <change-name> --export --harness <claude|opencode>`,
  which writes the text to a private file and returns `document_file`; the
  receiving worker runs `verify-file` on it (`@sai/policies/issue-format.md`
  § Change document (Transport)). Refresh and retain these references per that
  transport policy.

## Document-emit delivery

The document emit and the amendment carry free-text documents, so they travel
as files, never as JSON and never through a shell command: write each document
exactly as it will be displayed to its own file, and its verdicts to a verdicts
file (`[]`, or no verdicts file, when no line is flagged, each `line` counted in
the document file), all with the harness-native file-write tool per
`@sai/policies/issue-format.md` § Change document (Transport), then pass them as
absolute paths. A document emit that cannot be delivered (`DOCUMENT_READ_FAILED`
or `EVENT_UNPARSEABLE`) falls under `@sai/policies/stage-machine.md`
§ Corrective retry; a validation failure does not, and follows the retry rule of
the command that sends the document set. When the files cannot be prepared, the
emit stops and reports the error: there is no stdin fallback. Once the emit or
the amendment is recorded, close the directory with `transfer.js close`.

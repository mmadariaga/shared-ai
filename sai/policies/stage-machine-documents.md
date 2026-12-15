# Stage Machine — Change Documents

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/stage-machine.md` and follow it for the store, the verbs it
keeps, the responses, the corrective retry, and the degraded mode; this file
holds the document verbs and the document-emit delivery, which only
crystallization and the document protocols use.

## Verbs

- **Document emit**: `node <sai-state-path> emit --note "register the change documents" <id> explore-slice@1 --document-file <path> [--verdicts-file <path>] [--document-file <path> [--verdicts-file <path>] ...]`
  reads the complete set of change documents, one file per document in display
  order, and the bounded-judgment verdicts of each document
  (`@sai/policies/block-hygiene-judgment.md`) as a JSON array from the
  `--verdicts-file` that follows it (`[]`, or no verdicts file, when no line is
  flagged), instead of a hand-composed event. Every file is prepared per
  `@sai/policies/issue-format.md` § Change document (Transport). It
  validates the set with `sai/tools/change-document.js` before any session,
  machine, or registry read: each document is checked as one change document
  (as a member of a slice set when there are several) and the set is checked as
  a whole (unique change names, every out-of-scope `I#` in scope of a
  document, `Depends on:` names inside the set and acyclic). The set is
  dispatchable when it is structurally valid and every line the lexical
  pre-filter flagged carries a `context` verdict. On a dispatchable verdict it
  derives `{"recordedList": [...]}` from the `Change name:` values in
  dependency order, advances the machine, and stores in the session file, per
  change name, each document's text, its sha256 hash, and the verdicts of its
  flagged lines, in the same session-file write as the inventory; a later
  successful document emit replaces the stored documents together with the
  inventory, except that a slice whose document hash equals the stored one keeps
  its completion and its parked cursor, and the publication answer and the branch
  strategy stay when the
  set of change names is unchanged (the CLI hands the machine the names whose
  hash is unchanged as `unchanged`). A successful document emit also empties the
  `staleBlocks` list of `@sai/policies/stage-machine-explore.md` § Explore movement. The
  inventory, the document texts, their hashes, and their verdicts are one
  session-file write: when it fails the response is the `STORE_WRITE_FAILED`
  (or `STORE_CONFLICT`) error of `@sai/policies/stage-machine.md` § Responses,
  and the earlier inventory and documents stay intact. The set is validated as
  a whole: a structural violation, a repeated change name, a `Depends on:` that
  names a change outside the set or forms a cycle, a flagged line without a
  verdict, or a `violation` verdict records nothing and leaves the machine
  untouched. The emit reads no provider: a dependency whose issue is closed is
  already gone from the files `change-document.js check-set` rewrote before the
  emit, as `@sai/policies/issue-format.md` § Change document states. It always
  returns `received_at` and `validation: {ok,
  structural_ok, profile, documents: [{index, violations, flagged}], violations,
  flagged, judgment: {ok, pending, violations, unknown, invalid}}` (change names
  stay off the wire; `ok` is true only for a dispatchable set), plus the ordinary
  emit fields and the dependency `order` on a dispatchable verdict. A
  non-dispatchable verdict exits 1; `judgment.pending` lists the lines awaiting
  a verdict. A file that is not one change document (no `# <title>` first line,
  or a second document), an unreadable file, or an unparseable verdicts file is
  a delivery failure instead (`INVALID_EVENT` with `reason: "EVENT_UNPARSEABLE"`
  or `"DOCUMENT_READ_FAILED"`, exit 1). A `Ready to Propose` block is a retired
  format: it answers `reason: "RETIRED_FORMAT"` (exit 1), is rejected, and is
  never converted; the retired `--ready-to-propose` and `--block-file` forms
  are a usage error (exit 2). A dispatchable set is accepted only while
  `explore-idea@1` in the same session is at its `crystallize` stage (an absent
  state counts as `explore-change`); at any other stage nothing is recorded and
  the response is `INVALID_EVENT` with `reason: "STAGE_NOT_CRYSTALLIZE"`, the
  found `stage`, and the `explore-idea@1` pointer (exit 1). `--amend` is outside
  this check. On any other machine, or combined with `--progress`, the option is
  a usage error (exit 2). A document tool or validator module found in neither
  location relative to the CLI exits 2 naming the tried paths.
- **Document amend**: `node <sai-state-path> emit --note "amend the change document" <id> explore-slice@1 --amend <change-name> --document-file <path> [--verdicts-file <path>]`
  reads exactly one change document from the file, in the document emit's
  delivery form and with the same verdicts file. It validates the document
  exactly as the document emit does, then requires its `Change name:` to equal
  `<change-name>` (`INVALID_EVENT` with `reason: "AMEND_NAME_MISMATCH"`, exit 1)
  and the call to carry one document (`reason: "AMEND_DOCUMENT_COUNT"`, exit 1).
  `explore-slice@1` then accepts the amendment for a pending, stopped, or
  running slice: a slice that is completed (`rejected: "SLICE_COMPLETED"`) or not
  in the recorded inventory (`rejected: "UNKNOWN_SLICE"`) is rejected with exit 0
  and nothing stored. An accepted amendment replaces only that slice's stored
  text, hash, and verdicts in the session file; the inventory order, the other
  slices' stored entries, and the completed slices stay unchanged. The CLI
  compares the stored and the new document field by field
  (`change-document.js compare`) and answers `amend_kind`: `metadata` when only
  the `Backlog origin:` or `Explore origin:` lines of `## Change` changed,
  `content` otherwise. A `metadata` amendment keeps the route authorization: a
  running slice is amended in place and a parked cursor stays. A `content`
  amendment voids it: the slice returns to pending without a cursor (a running
  slice is released) and the route gate closes, so the route selector is
  presented again. An accepted amendment removes its slice from the
  `staleBlocks` list of `@sai/policies/stage-machine-explore.md` § Explore movement. It returns the document emit's
  `validation`, the `amend_kind`, plus the ordinary emit fields. The replacement
  is written together with the machine outcome in one session-file write, so a
  store failure (`@sai/policies/stage-machine.md` § Responses) leaves the previous entry stored. A
  non-dispatchable document returns `validation` alone, exits 1, and replaces
  nothing. The option is accepted only with `--document-file` on
  `explore-slice@1`; otherwise it is a usage error (exit 2).
  Both registration and amendment use the `--document-file <path> [--verdicts-file <path>]` form on both harnesses, with no content through a shell command; the per-line `validation` of a document comes from `change-document.js check --document-file <path>` (`@sai/policies/issue-format.md` § Change document (Transport)).
- **Block**: `node <sai-state-path> block --note "read the change document" <id> <change-name>` returns
  `{received_at, hash, text}` for one recorded slice: the exact validated change
  document text and its sha256 hash as the document emit (or the latest
  amendment) stored them. When the session, the stored documents, or that change
  name is absent it returns `{received_at, error: "BLOCK_NOT_FOUND"}` and exits 1,
  with no text. Plan and Direct Build dispatches, and every later reading of a
  slice's document by an Explore route, take document text only from this verb,
  never from conversation. The receiving worker runs `verify-file` on the
  exported `document_file` (`@sai/policies/issue-format.md` § Change document
  (Transport)). For worker delivery use `node <sai-state-path> block --note "export the change document" <id> <change-name> --export --harness <claude|opencode>` instead: it checks the stored hash and writes the text directly through `transfer.js` into a private file. It returns `{received_at, hash, document_file, transfer_dir}` without text. An export failure returns `BLOCK_EXPORT_FAILED` and its reason (exit 1); a missing document still returns `BLOCK_NOT_FOUND`. The harness is mandatory for export (exit 2 on omission or invalid value). Refresh and retain these references per the change document transport policy.

## Document-emit delivery

**Document emits are the one exception.** The document emit carries free-text
documents, so it travels as files, never as single-quoted JSON and never
through a shell command: each document in its own file and its verdicts in a
verdicts file, all written with the harness-native file-write tool per
`@sai/policies/issue-format.md` § Change document (Transport), then
passed as absolute paths. The invocation is identical in Bash and PowerShell 7
on both Claude Code and opencode. Write each document exactly as it will be
displayed:

```text
node <sai-state-path> emit --note "register the change documents" <id> explore-slice@1 --document-file <path> --verdicts-file <path> --document-file <path> --verdicts-file <path>
```

Each verdicts file holds one JSON array: the verdicts the hygiene judgment
supplies for the document before it, or `[]` when no line is flagged, with each
`line` counted in the document file. A file write keeps non-ASCII characters
byte for byte; the section headings and the keys of `## Change` are English and
the change names are kebab-case ASCII. A document emit that cannot be delivered
returns `DOCUMENT_READ_FAILED` or `EVENT_UNPARSEABLE` and falls under
`@sai/policies/stage-machine.md` § Corrective retry; a validation failure does not, and follows the retry rule of the command
that sends the document set. When the files cannot be prepared, the emit stops and
reports the error: there is no stdin fallback.

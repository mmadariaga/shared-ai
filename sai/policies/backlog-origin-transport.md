# Published origin transport

Explore calls this owner after a completed backlog publication on any supported
provider and before its optional branch action or route picker. A completed single
publication of one stored change document and a completed slice-set publication
each take their own mode below; no other publication has a transport operation.
This is provenance transport only: publication confirmation remains owned by
`to-backlog`; no implementation or assignment runs. The protocol is identical in
Claude Code and opencode.

Fetch `@sai/policies/stage-machine.md` and use it for the store.
Fetch `@sai/policies/stage-machine-documents.md` and use its stored-document and amendment protocol.
Fetch `@sai/policies/tool-resolution.md` to locate `change-document.js`.

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Fetch `@sai/policies/block-hygiene-judgment.md` for amendment validation.

## Single publication

A completed single publication of one stored change document returns the created
issue's `issue.url`. The transport writes it into that document as
`Backlog origin:` and amends the stored document. It requires exactly one stored
document: with several, the set mode below applies or the action stops, and the
single mode never chooses one document. A publication with no stored document at
that moment has no origin to write, and none is invented. Only creation is
transported: the completed result of `to-backlog`'s `publish` operation, or of its
`recover` for a lost creation response. An `update` or `recover-update` result keeps
the origin the document already carries and is never rewritten.

1. Export the stored document with `node <sai-state-path> block --note "export the change document" <id> <name> --export --harness <claude|opencode>` and verify the returned reference with
   `change-document.js verify-file --document-file <path> --document-hash <sha256>`.
   `set-origin` reads its file without a hash, so this check comes first; a
   missing, unreadable, or mismatched file stops the transport.
2. Call `change-document.js set-origin --document-file <path> --origin <issue.url> --harness <claude|opencode>`
   and require `ok: true`. It writes the URL as the `Backlog origin:` line of
   `## Change`, preserves the other bytes, and returns
   `{ok, action, origin, hash, document_file, transfer_dir}`:
   - `inserted` continues with the returned file.
   - `unchanged` means the document already names that URL: keep the stored
     document and its hash, amend nothing, and close the returned directory once
     no continuation needs it.
   - `kept` means the document names a different origin: the transport refuses
     without amending, closes the returned directory, reports the conflict, and
     stops before the branch action and the route selector.
3. On `inserted`, run the **Reference precheck** of `crystallization-protocol.md` on the returned file, then validate it with the dispatchable contract and
   bounded hygiene judgment. Save its verdicts in a separate JSON-array file and use the
   `node <sai-state-path> emit --note "amend the change document" <id> explore-slice@1 --amend <name> --document-file <new path> --verdicts-file <path>`
   operation. When the precheck changed nothing, the amendment is metadata-only (`change-document.js compare` reports
   `metadata`); a precheck correction makes it a `content` amendment, handled per
   `route-selector.md` § Single-slice amendment. A metadata-only amendment preserves the other bytes, dependencies, E/I items, and the
   route authorization or parked cursor, and adds no store field.
4. Export the amended document again and require its file bytes/hash to equal the
   file the precheck left (the tool's amended output when it changed nothing) and the validator-extracted `backlog_origin` to equal
   `issue.url`. Never patch the session file or reuse a pre-amendment hash.

A completed publication that carries no `issue.url`, and a failed or uncertain
publication, writes and amends nothing and stops route selection until it is
resolved or stopped. A transport that fails after a completed publication — at
export, verification, `set-origin`, check, amendment, or re-export — stays
pending: report it and wait for retry or stop before branch questions, route
selection, or any cold worker dispatch.

## Set publication

1. Require the verified publication result's complete `correspondence`, with
   one child URL per recorded change name and the parent URL separately. Read
   every corresponding original document through `node <sai-state-path> block --note "export the change document" <id> <name> --export --harness <claude|opencode>`;
   a missing document or conflicting origin stops transport before route dispatch.
2. Call `change-document.js attach-origin --harness <claude|opencode>` with JSON
   `{document_files: [{document_file, hash}], correspondence}` in `--input-file <path>` per `@sai/policies/tool-resolution.md` § Invocation (structured input is an input file). Supply all
   exported references, not document text. The tool verifies each file, reads and
   updates the set mechanically, and returns new private `document_file`/`hash`
   references with their `transfer_dir`, not amended text for model copying.
   Require `ok: true`. The tool inserts only each actual child URL as
   the `Backlog origin:` line of `## Change`; it preserves the other bytes, dependencies,
   E/I items, and scope. A document whose origin is the set's parent (an adopted
   originating issue) gets its child URL in that place. It refuses incomplete
   mappings or any other conflicting origin.
3. Run the **Reference precheck** of `crystallization-protocol.md` on each returned file, then validate it with the dispatchable contract and bounded
   hygiene judgment. Save its verdicts in a separate JSON-array file and use
   `node <sai-state-path> emit --note "amend the change document" <id> explore-slice@1 --amend <name> --document-file <new path> --verdicts-file <path>`
   operation. Preserve the inventory and route state. The store recomputes the
   hashes; never patch the session file or reuse an old hash/verdict line number.
4. Export every amended document again. Require its file bytes/hash to equal the file the
   precheck left (the tool's amended output when it changed nothing) through a mechanical comparison, and the validator-extracted `backlog_origin` to match the selected
   child correspondence. A rejection or
   partial transport remains pending: report it and wait for retry/stop before
   branch questions, route selection or any cold worker dispatch.

## After either mode

Retain all export and amended-output directories until continuations and recovery
no longer need them, then close them through `transfer.js close`. Later planning
dispatch uses only fresh amended stored-file/hash references under
`issue-format.md` § Change document (Transport). Spec persists the validated
`backlog_origin` in the change's `.openspec.yaml` during proposal creation; the
backfill instructions § 6a and the no-specs compose persist it the same way, and
fresh standalone implementation reads that key and verifies
the actual child independently. Parent context never replaces child origin.
Manual handoff also uses the amended stored document, not the earlier displayed
pre-publication text; display the selected amended document for copying when that
route is chosen. This adds no planning or implementation dispatch. The `Closes`
line of the pull request and of the archive commit still comes from
`backlog_origin` in the active or archived `.openspec.yaml`; `to-pr` and
`archive-plan` do not change, and an issue on another host or repository produces
no closing line.

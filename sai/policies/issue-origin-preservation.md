# Issue origin preservation

Fetch? `@sai/policies/tool-results.md` and follow it before reading a tool result.

Apply the same protocol in Claude Code and opencode. `Backlog origin` in a
change document and `backlog_origin` in `.openspec.yaml` carry the selected
change's issue URL, never a parent substituted for a child.

Fetch? `@sai/policies/stage-machine-documents.md` before the amendment or the export call below.

Accept provenance from an imported issue, verified conversation evidence, or a
valid origin already in the selected change's metadata. Validate a document's URL
with `change-document.js`'s check. For a metadata-only input, use
that validator's existing canonical URL check:
`backlog-slice-identity.normalize(value, backlog-slice-identity.platformFor(value))`
must equal the received value. Resolve these tool modules through
`tool-resolution.md`; remote identity verification remains with the existing
provider workflow.
Retain a valid existing origin when no new origin is supplied. Conflicting
origins are not permission to overwrite either one: retain the existing valid
value, warn, and continue without assigning new closing intent.

For a published slice set, use `backlog-origin-transport.md`'s validated
`change-document.js attach-origin` and amendment protocol with the verified child
correspondence. For an imported single issue, include its verified URL when creating
the document. A published change document holds no URL of its own publication, so
when the imported issue is a change document, `change-document.js sections --origin
<url>` reports the `Backlog origin:` the change takes: the imported URL when the
document has none, the existing value with a warning when it names a different
issue. If the document was already prepared, export it from the store, run
`change-document.js set-origin --document-file <path> --origin <url> --harness
<claude|opencode>` (it adds only its `Backlog origin:` line, keeps a different
existing value, and returns a new private file and its hash), run the existing
dispatchable check and bounded hygiene judgment on that file, then submit it through
`sai-state emit`'s existing `--amend <name> --document-file <path>` operation.
Re-read the amended document with `node <sai-state-path> block --note "export the amended document" <id> <change-name> --export
--harness <claude|opencode>` and check its extracted origin and the refreshed `hash`
it returns before dispatch; when the export returns `BLOCK_EXPORT_FAILED` or
`BLOCK_NOT_FOUND`, stop before dispatch. Never patch the session file or reuse a
pre-amendment hash. This amendment uses the same document line and validation
mechanism, not a separate origin envelope.

At each handoff where an origin is known, compare the received origin with the
outgoing document or metadata: planning output, backfill draft, materialized
metadata, and the archived `.openspec.yaml`. Read both sides of an archive move;
do not assume the CLI drops metadata. Preserve the value through the existing
metadata write owner, not through a second transport field. A missing or
unverifiable origin is non-blocking: warn with the change name and affected
handoff, continue the remaining work, and omit unsupported closing intent.
Do not invent a URL from a branch identifier or an ordinary `Refs` mention.
When no issue association was ever known, omit the key silently.

Archive commit messages consume the archived value through `commit-rules.md`
§ Closing Lines. The pull request tool consumes those commit closing lines;
its existing provider/host restrictions, repository-qualified identities,
parent-completeness check, and preservation of manual text remain in force.
This policy adds no Azure Boards closing-reference support.

# Crystallized slice publication

Reach this branch only for an explicitly crystallized slice set, including a
one-slice set: with no origin it creates the parent, with an originating issue
it adopts that issue as the parent. An ordinary request without slices follows
the existing one-item branch (an origin without slices keeps update mode).
Updating a previously published set retains its correspondence and children;
this branch grants no additional child creation on update.

After reading an origin baseline, inspect its `sai-backlog-slices@1` marker as
data. A parent marker selects **Published set update** below, before `query-set`;
an unmarked origin or a child marker keeps the new-set route below.

## Published set update

Use `query-set-update --input-file` with `origin` (the canonical parent URL), the agreed
whole-objective `title` and `description`, and `documents`, one verified file
reference per document of the complete refined set (`query-set-update --help`). Preserve each document's existing child
`Backlog origin:`. The tool resolves children by recorded change name and URL, not
document order,
and verifies the complete correspondence before execution. Added, removed or
renamed slices, or changed dependency edges, return `composition-changed` with
the differences: show them and publish nothing. An unreadable or incompatible
child also blocks the whole update; ask for clarification rather than infer a mapping.
`invalid-body` also blocks it and lists in `problems` each body `/sai-plan` could not
import: correct the document with the user and prepare again.

On `no_changes`, report that no update is necessary and finish without writes.
On `ready`, read the path in `review_file` and show the file's contents unchanged. It
holds, for each changed issue, its destination, visibility, diff, planning changes
and the provider note, and it names the issues that stay unchanged.
When section 3 calls for a question, ask once: "Update only these
issues' titles and descriptions to this exact content?" Offer confirm, edit,
and cancel.
Follow the approval rule for that exact proposal under `SKILL.md` section 3, its
auto-approved publication included (in caller mode, `caller.md` governs it);
cancellation writes nothing. Any edit
returns to preparation and a new confirmation.

After approval, prepare the receipt as `SKILL.md` section 4 says, then call
`update-set` with the same request, unchanged `confirmation`, and that fresh
private `receipt` path. This
lane uses only content updates: it creates no issues and changes no states,
comments, assignments, Project membership, or relationships. It checks the
whole remote set before each changed issue's write; concurrent edits stop
pending writes and require a refreshed comparison and new explicit approval.
Updates are not indivisible: already-applied changes remain applied.

Report `updated`, `unchanged`, `pending`, and the receipt path. For a partial or
uncertain result, warn with the completed work, the pending work, and the receipt
path, then call `recover-set-update` with that receipt and `auto_continue: true`
first. It reads remote state, updates only the private record, skips content
already applied, distinguishes pending from divergent content, and resumes
verified pending operations once within the original set approval when the
receipt's single automatic retry is unconsumed. Report verified completion;
otherwise show the verified state. After the retry is consumed, a further
`continue-set-update` needs an explicit answer and the fresh `continuation` as
`confirmation`, without `automatic_retry`. Without a continuation, show the
blocker and refresh the proposal for another explicit confirmation; never retry
old content over remote edits. Keep the
existing correspondence and origin URLs for the caller; no identity changes
or new origin transport are needed. End without assignment or implementation.

## Originating issue

With an unambiguous originating issue (`SKILL.md` section 1), also load the
provider's creation file (`providers/<provider id>.md` beside `SKILL.md`, the
registry's `instructions`): `update.md` loaded only its update file, and the set
follows the creation file's representation, content format, type, and disclosure
rules. The origin is the parent of the set: never create a replacement parent, never close the origin or
mark it superseded, and offer no new-parent option. Read it as `update.md`
does (`resolve-origin`, then `read-update`) and pass the canonical URL as
`origin` and the `baseline_digest` it returned as `origin_baseline_digest` in
`query-set` and `publish-set`; the destination derives from the origin, and `repository`,
when supplied, must be the origin's own. The whole-objective `description`
becomes the origin's new description (its title is kept) and appears in the
proposal beside the origin's current description, its existing children, and
the children to create; the single publication confirmation covers all of it.
The origin is rewritten last, after every child exists and is linked, so an
interrupted publication leaves its original text and `continue-set` resumes with
the same origin as parent. Existing children without a SAI marker stay linked
and are listed. An origin that is itself a published child keeps its parent link
and its earlier correspondence (the marker's `child_of`, plus its `Parent:` and
`Depends on:` values when its new description has a `## Change` section), and its new slices become its children. On `blocked`,
report its `reason` and stop. `needs_input` with `stale-baseline` means the origin changed since it was
read: read it again, prepare, and ask for approval again. A user who wants a new
parent publishes without an origin.

Use the existing whole-objective parent title/description and every agreed
slice document verbatim: each child issue is its change document (the title line is
the issue title and the rest is the description) plus the `sai-backlog-slices@1`
correspondence marker, with no model drafting. There is no second decomposition or
breakdown approval. Resolve content ambiguity with the user; do not synthesize
replacement slices. Call `query-set` with the selected provider's ordinary
destination/content fields and `documents`, one verified file reference per
document of the complete set (`query-set --help`). The tool verifies each file, and the single dependency validator
checks the whole set and returns stable blocker-first order. Resolve invalid
dependencies before delivery or publication without changing agreements alone.

Show the complete parent and every complete child in returned order, the exact
destination/visibility/Project when applicable, and relation operations. State the returned
representation: native hierarchy when supported; otherwise written references.
Disclose the returned dependency representation too: native blocker relations
when supported, otherwise written immediate references. Only agreed immediate
edges are created; execution order and branch ancestry add none.
The approved relation recipe writes the relations inside each body's `## Change`
section, one line per key: `Parent:` and `Child:` take issue URLs, and `Depends on:` and
`Blocked by:` take the issue URL of each sibling they name, every other value kept as written
(`change-document-format.md` § Change). A body without `## Change` gets no relation
line. The structured correspondence follows the section as a marker. Assignees,
labels and state stay intact. The tool checks every body as `/sai-plan` imports it,
before the first creation and again before the first relation: a body that fails is named in
`message`, with nothing created (`failure_before_publication`) or no link written
(`partial_failure`).
Obtain the explicit publication confirmation for this entire proposal under
`SKILL.md` section 3, its auto-approved publication included; in caller mode,
`caller.md` governs it.

After approval, prepare the receipt as `SKILL.md` section 4 says, then call
`publish-set` with the same request, unchanged `confirmation` and that new
private receipt path. Each
creation, Project membership, written reference, and native hierarchy link is a
separate verified operation when applicable. Retain returned `correspondence` with
`version`, `platform`, `parent`, and `slices` (change_name, issue, depends_on).

**Running and waiting.** `publish-set`, `continue-set`, `continue-set-update`, and
a `recover-set` or `recover-set-update` with `auto_continue` can take minutes, because
each creation is several remote calls. Run each in the background with no shell
timeout (Claude Code `Bash` with `run_in_background: true`, opencode shell with
`background: true`), sending its output to a log file. The tool writes the one final
JSON object to stdout: read the result from the last line of the log. A provider that
reports its steps (the Azure DevOps provider does; GitHub and GitLab write none) also
writes one progress line per remote step to stderr, naming the step, the item index,
the work item number, and the elapsed time: read the progress of such a provider from
the log, and for the others wait for the final object. Never interrupt the run, and never end it with
a timeout of your own: after an interruption, call `recover-set` with the saved
receipt first.

On a partial or uncertain result, or after an interruption:
Fetch? `@skills/to-backlog/publication-recovery.md`, and follow it with
`recover-set`. Show `created`, `pending`, and the receipt. A lost creation
response returns candidates, never another creation. Ask the user to identify
the existing result and send `identified: {"<index>": "<issue URL>"}`. If
unresolved, consult the user. After the automatic retry is consumed, show
pending operations and obtain an explicit response before `continue-set` with
the fresh `continuation` as its `confirmation`. Changed content or visibility
requires renewed review, not automatic replay.

If native relationship operations fail, `recover-set` with `fallback: "written"`
proposes written hierarchy/dependencies and lists native links already verified. Show
that limitation and ask the user to approve the changed representation. Only
then call `continue-set` with that fallback and its new confirmation token.
This leaves existing native links intact and never claims remaining links are
native. An uncertain creation must still be identified before continuation.
Report only verified success. End without assignment or implementation.

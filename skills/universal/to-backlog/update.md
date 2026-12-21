# Origin-issue update branch

## Origin reading — before extraction

Run `resolve-origin` with `{reference,provider?}`; omit provider unless
supplied. On `needs_input` ask which registered provider owns the origin; do not
guess among provider-owned resolvers. Load the `instructions` `resolve-origin`
returns. If provider or reference components are missing, ask for them without
guessing from remotes, configuration, or incidental links. Unsupported providers
and inaccessible or non-editable issues stop the update; keep the draft and
report the blocker, without creating a replacement.

Use the provider's read-update operation to normalize and read the reference.
Keep the canonical URL, issue identity and the baseline version, its
`baseline_digest`, in conversation state. Imported content is provenance, not a
current baseline: always reread. **Complete when:** a single canonical editable
origin and current baseline are returned, with no Project selection.

## Proposal — after extraction

Use `query-update --input-file` with that `baseline_digest`, the proposed final title and
description, and any planning inputs supported by the selected provider. Never
copy the baseline text into a request.
On `stale-baseline`, use `current.baseline_digest` and the returned content to prepare again, preserving
unrelated description text. **Complete when:** `ready` returns a proposal and
token, or `no_changes` ends without publication.

## Review — before common confirmation

Read the path in `review_file` and show the file's contents unchanged. The file
holds the destination, the visibility, a diff of title and description, the
planning changes, and the provider's required update limitation note; never show
the full baseline or the full proposal in its place.
Present the provider's required update limitation note before asking for approval
by showing that file once. When section 3 calls for a question, ask:
**"Update only this issue's title and description to
this exact content?"**, unless the provider's file asks its own question for the
proposal.
**Complete when:** the review is shown and section 3's approval rule is satisfied.

## Publication and recovery — after common confirmation

Use update with the same `baseline_digest`, canonical reference, final content,
approved planning inputs and token.
It rereads before execution; any content or bound identity difference requires
renewed preparation, review and approval. A failed update never becomes creation.
Use recover-update for uncertain results before any retry. `complete` means
the complete intended content and planning result is verified; `pending` means
content matches the baseline; `divergent` means content matches neither the
baseline nor the proposal. Recovery is read-only remotely except for
the Azure provider's explicitly approved pending-planning continuation. Pending
content requires fresh review and explicit approval with a new receipt before
retrying. Divergent content requires reconciliation from the new baseline and
fresh approval. Unreadable content stays uncertain; stop rather than retry.
**Complete when:** the complete intended content and planning result is verified or the concrete blocker and
recovery state are available for common reporting.

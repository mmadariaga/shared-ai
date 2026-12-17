# Azure Boards creation

Use `provider:"azuredevops"`. Services only. Require Node, the existing Azure CLI
and its azure-devops extension, authentication and project write access. A
missing Azure CLI or azure-devops extension is reported, never installed; report
any missing access without changing credentials or global defaults.

## Prepare and approve

`resolve` accepts explicit `organization` (cloud HTTPS URL), `project` (name),
and optional `repository` (cloud repository or project URL). Ask only for missing
fields reported by `needs_input`; incompatible data stops. Here Project means
Azure team project, not a GitHub Project insertion.

Run `query` (`--help`). Ask for the exact work-item `type` when absent; it
belongs to this invocation only, never a persistent default. Invalid types stop.
For ordinary publication, pass the intended parent PBI known in context as
`parent` (native work-item ID or full URL). Pass `iteration` (native iteration
path, or `current` with the Azure `team` name) only when a sprint is explicitly
requested, translating a natural-language current-sprint request to `current`.
Pass `assignToMe:true` only on an explicit request to assign the authenticated
user. Include all of the returned `planning` proposal in publication approval.
Resolve reported ambiguity with the user rather than inventing a reference or
changing scope. Project rules stay enabled. Missing additional required fields
stop creation; do not supply them automatically or bypass rules.

Read `azuredevops-content.md` before description editing. Show the returned
organization, project, visibility, type, title, every planning change, and the
full outgoing Markdown as literal content (a new work item is created in Markdown
format). Ask **"Apply this exact work-item content and these planning changes?"**
Complete when the outgoing proposal and unchanged token have explicit approval.

## Write once and recover

After confirmation, run `publish` with the same source fields, the unchanged
`confirmation`, and the prepared `receipt`.

`complete` requires a remotely verified URL. `failure_before_publication` means
no write was attempted. `rejected` is a confirmed server rejection; report it and
consult the user. On `uncertain`, keep the receipt and recover per
`publication-recovery.md`. If the write response was lost, show candidate links
and ask for the actual created URL, then pass it as `issueUrl`. A coincident
title is not evidence. Zero or multiple plausible matches require clarification,
never automatic repeat creation.

Ordinary publication completes content first, then applies only the approved
parent, iteration and authenticated-user assignment. `partial_failure` reports
confirmed content and pending planning changes, never a failed creation to
repeat. Verify the saved receipt with `recover`. To finish a verified pending
result, show its current state and pending changes, obtain explicit approval,
then pass the returned `continuation` as `confirmation` with `approved:true`
and the same receipt to `recover`. A conflict needs reconciliation and fresh
approval.

## Slice sets

Pass the ordinary project, the explicit invocation-scoped `type`, the source
parent content, and the complete `documents`. The selected type applies to parent
and children: show it for each item before approval. Incompatible types or
hierarchy rules require a human decision about scope changes, not an automatic
type change. Every work item a set creates is Markdown: a document with raw HTML
outside code, which Azure rewrites, is refused before any write. Show the full
outgoing Markdown of each item. An originating work item keeps its own format, so
a set may mix Markdown and HTML work items. Only agreed immediate dependencies
receive Predecessor links. On an established native relation failure, the
explicitly approved written fallback is available; already-created native links
stay intact and are disclosed. Read-only `lookup-slice` requires project,
explicit type and change name. A creation reads the IDs of one query, and
`recover-set` and `lookup-slice` read only the new or matching work items, so
their cost grows with the set, not with the project.

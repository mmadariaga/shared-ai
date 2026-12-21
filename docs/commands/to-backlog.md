# `/to-backlog`

## Command function

Captures agreed work from the current conversation as a GitHub issue, GitLab
issue, or Azure Boards work item. In Claude Code and opencode, it creates one
item or refines the originating item's title and description after approval.
It needs no OpenSpec setup.

For GitHub, GitLab ordinary project issues and Azure DevOps Services,
crystallized slices publish the agreed whole-objective parent and one child per
complete slice (including one slice), after full publication confirmation
without another breakdown approval. GitLab uses written hierarchy and native
blocking links; Azure uses native Parent/Child and Predecessor links. Native
relation failures require approval for a disclosed written fallback. Azure's
selected invocation-scoped type applies to every item, with project rules
enabled. See [Backlog workflows](../backlog.md#import-an-item) for dependency
validation and partial-result recovery.

A crystallized change from `/sai-explore` is published as its change document: the
title line is the issue title and the rest is the description, with nothing
rewritten, and an imported published document takes the imported URL as its
`Backlog origin:` when it has none.

An imported already-published slice set can be refined and updated in place.
One confirmation covers the exact parent and child content; only issues with
differences are written. Change names, child identities, and dependency edges
must stay unchanged (document order may change). Added, removed, renamed, missing,
or ambiguous children block the entire update. Remote edits require refreshed
comparison and approval. Partial results retain a private recovery record so
completed updates are not repeated. This content-only lane changes no issue
state, assignment, comments, Project membership, or relationships.

## Inputs and flags

Invoke `/to-backlog` in the conversation containing the work to capture. There
are no documented behavior flags. Supply destination choices in conversation or
the [project settings](../project-settings.md) file; explicit fields win over
settings, then Git remotes. Provider hosting does not override an explicit backlog choice. See
[destination settings and provider requirements](../backlog.md#capture-or-update-work).

## In detail

If the conversation starts from an existing issue/work item, the skill updates
that origin; for a crystallized slice set it publishes the slices as children of
that origin and rewrites its description with the agreed objective. Import via `/from-backlog` is optional: a direct starting reference
also qualifies. Later reference links are not targets. Ambiguous origins require
clarification; an inaccessible origin never causes replacement creation.

New items summarize agreed problem, goal, scope, exclusions, unresolved
questions, and maturity. Optional edge cases and implementation details reflect
actual agreement, not suggestions silently promoted into requirements. Updates
preserve unrelated description content and stable identifiers. State, comments,
labels, and Project membership are outside update scope. Ordinary Azure Boards
creation and updates also complete the intended parent PBI when its ID or URL
is known in context. Sprint changes require an explicit request (including
"use the current sprint"), and assignment requires an explicit request to assign
the authenticated current user. Other assignees and work-item state changes
remain outside scope.

Creation inserts GitHub issues into a writable Project when one is used, creates
GitHub issues without a Project when none is chosen or available, creates GitLab
issues without board insertion, or asks for the Azure work-item type for this
invocation. The GitHub Project is optional; the proposal states when the issue
will have none.
For creation, you review full content and the exact destination before confirming, editing,
or cancelling. Azure Boards creates Markdown work items and shows the outgoing
Markdown; updating an existing HTML work item shows the converted outgoing HTML.
For an existing item or published set, a `ready` update result names
`review_file`, a file beside the request that holds the destination, the visibility,
a diff of title and description, the planning changes, and the provider's update note.
The command shows that file unchanged instead of repeating the full baseline and proposal.
A changed update baseline requires fresh approval; the proposal operation reports
a no-op only when the intended content and all requested planning fields match.
Before approving an update, GitHub and GitLab show that their content check and
write cannot be made atomic, so a concurrent edit in between can be overwritten.
Azure's write is guarded by the confirmed revision.
For ordinary Azure Boards publication, approval covers the content and every
planning change, including automatic parent linkage, and the question reads
"Apply this exact work-item content and these planning changes?". The tool publishes content
first, then applies approved planning fields in a separate revision-tested
request. Recovery verifies both steps and completes only pending authorized
changes after explicit continuation approval; it does not recreate the item.

With the project setting `publication.autoApprove` set to `true`
([Publication auto-approval](../project-settings.md#publication-auto-approval)), the command
shows the same review (full proposal for creation, diff for updates) and publishes with the unchanged
confirmation token, asking no approval question. The tool reads the setting and binds it into
the token. The question is still asked when the update baseline is stale or recovery finds
divergent remote content, and when you ask in the conversation to review before publishing.

Publication runs once. Keep the reported receipt and existing item link after a
partial or uncertain result: recovery verifies outcomes and, in the same step,
retries verified pending work once; it never recreates an item automatically. See [publication and recovery](../backlog.md#capture-or-update-work).

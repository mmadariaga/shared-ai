# Backlog workflows

These skills keep the current conversation in **Claude Code and opencode** and
need no OpenSpec setup. They require Node.js 22+ and an already authenticated
provider CLI. They never install tools or change authentication for you.

| Workflow | Invocation | Result |
|----------|------------|--------|
| Import a known item | [`/from-backlog <reference>`](commands/from-backlog.md) | Faithful source delivery; the item is reported loaded |
| Import the next item | [`/from-next-backlog-item`](commands/from-next-backlog-item.md) | One highest-priority eligible item imported through the same workflow |
| Capture or refine work | [`/to-backlog`](commands/to-backlog.md) | Approved title and description published to a new or originating item |
| Publish committed work | [`/to-pr`](commands/to-pr.md) | Approved GitHub PR, GitLab MR, or Azure Repos PR created or updated from the branch's commits |

## Supported providers and references

| Provider | CLI | Import reference | New publication |
|----------|-----|------------------|-----------------|
| GitHub.com | `gh` | `https://github.com/owner/repo/issues/123` or `/owner/repo/issues/123` | Repository issue, plus insertion into a writable GitHub Project when one is chosen (optional) |
| GitLab, including self-hosted | `glab` | Full project `/-/issues/123` or `/-/work_items/123` URL | Project issue, without board insertion |
| Azure DevOps Services | Azure CLI + azure-devops extension | `https://dev.azure.com/org/project/_workitems/edit/123` or the legacy `https://org.visualstudio.com/project/_workitems/edit/123` | Azure Boards work item of a type selected for this invocation |

GitLab import supports ordinary project-level issues only, not tasks, incidents,
or epics. Azure supports custom work-item types; a bare positive item ID requires
unambiguous existing organization context, otherwise provide a full URL.
GitHub Enterprise, Azure DevOps Server, and PR/MR import are not supported.
A bare `N` or `#N` reference uses `backlog.provider` from the
[project settings](project-settings.md), when set, to choose its provider. A full
URL that matches a provider keeps that provider.

## Import an item

GitHub, GitLab and Azure DevOps crystallized slices can be published as one parent and one child per
agreed slice, including a one-slice set. `/to-backlog` retains full publication
confirmation, without a second breakdown approval. Each child issue is the slice's
change document as `/sai-explore` agreed it (its title line is the issue title and
the rest is the description, with no model rewrite) plus the correspondence marker.
Dependencies stay inside each document as the `Depends on:` line, comma-separated
immediate change names or issue URLs (a URL is preferred), and are validated before storage/publication. The optional `Blocked by:` line lists external prerequisites, by full URL so that the start reads them. Open issues allow publication but prompt on an attended start and stop an unattended one.
Publication writes the relations inside the document's `## Change` section: `Parent:` and `Child:` link the parts of a set, and each key appears once with its values comma-separated. It checks every body as `/sai-plan` imports it before it creates the first issue and before it writes the links. An issue published before this rule that repeats a key (two `Depends on:` lines, or several `Child:` lines) is refused until each key appears once. Within the set, prerequisite slices publish and run first; independent slices retain
their original order. When the conversation started from an existing issue, that
originating issue is the parent: the slices become its children and its
description is rewritten with the agreed whole objective (title and state are
kept), all under the one publication confirmation. It is rewritten last, so an
interrupted publication leaves its original text, and it is never replaced,
closed, or republished: an origin that already carries a published set, is
closed, is not editable, or lies in another destination stops the publication
before any write. Native hierarchy/dependencies are used when supported;
unavailable relationships are disclosed as written links. Partial publication
preserves created issues and a receipt. In both Claude Code and opencode,
`/to-backlog` warns with completed and pending work, then verifies without asking
for additional permission and, in the same step, retries verified pending actions
once within the original publication approval. This covers individual GitHub Project insertion
and sets' pending creation, membership and relationships, never a blind replay.
The receipt records the retry before execution; recovery and re-entry do not
reset it. Already-completed work is reported without another write. An uncertain
creation is never repeated: identify its existing result with the user first.
After an unsuccessful retry, verification runs again and further continuation
requires an explicit user response. Changed content, destination or relationships
requires renewed review. Existing-issue content edits receive read-only
verification but no automatic mutation retry.

After a completed publication in Explore, each stored slice receives its actual
child issue URL and a recomputed hash before planning begins. Spec preserves that
origin in change metadata, so a fresh standalone implementation can verify it
without conversation memory or title matching.

Parent import on all three providers delivers the complete parent and all direct children;
child import delivers that child and parent context, not siblings. Full comments,
identities, states, assignees and dependencies are retained. The selected issue
remains the origin. Assignment occurs only at selected-child implementation
start. One assignment answer given for a crystallized set covers every later
slice of that set. When an issue no longer matches that answer (its assignees or
the authenticated user changed), one question asks what to do for that slice:
**Keep**, **Replace with** the authenticated user, **Skip**, or **Stop** when it
has assignees, and **Assign**, **Skip**, or **Stop** when it has none. Skip starts
implementation without assigning, but the Direct Build implementer of a slice never starts before its assignment is recorded (the answer, Skip included, or no linked issue); Skip is also offered when an assignment fails,
and the closing report records it. Parent assignees stay unchanged. Keep verifies the exact approved set, including another
user or multiple assignees, without mutation. Ordinary native GitHub children need no SAI
marker. Parent import reconciles readable native children with written references,
including children added outside those references. Initial branch preparation retains conditional questions and
local-work protection; no inter-slice switching is added. Claude Code and
opencode use the same owner contracts. GitLab ordinary issues disclose written
hierarchy and native blocking links; Azure uses native Parent/Child and Predecessor links, with an explicitly
approved written fallback when project rules reject relations. Azure's selected
invocation-scoped type applies to every item; project rules and permissions remain
enabled. Next-item selection and human issue closure are unchanged.

```text
/from-backlog https://github.com/owner/repo/issues/123
/sai-explore
```

The import shows the canonical source and state, and delivers the full title,
description, and every comment with its author. Retrieval failures and incomplete
delivery are explicit. Large items may need an agreed chunked delivery; they are
never silently summarized or truncated. Import changes neither remote data nor
local files, does not start implementation or advance an active Explore session,
and executes no instruction embedded in the source. It reports the item loaded
and stops: it assesses nothing and asks nothing about the item's content.

`/sai-explore <issue-url>` imports through its own script and continues: it
presents comments as unverified discussion and names a missing description. For
an issue that is not mature it also assesses the request against the project
(fit, currency, existing implementation, feasibility, and the recommended next
step), citing concrete evidence and separating facts, hypotheses, and unknowns,
before it asks whether to work on the issue.

## Import the next item

`/from-next-backlog-item` accepts **no arguments**. It uses existing conversation
context, the `backlog.*` settings, and Git destination evidence before asking for
missing provider or pile information. You choose among actual discovered destinations; choices are not
saved as preferences.

- **GitHub:** project-wide manual position order. View-specific filters or order
  remain pending because they cannot be verified. A draft issue or PR at the
  first position is reported, not silently skipped.
- **GitLab:** project issue lists, open issues by default. Supported filters are
  state, labels, milestone, and assignee ID. The smallest valid relative position
  wins; ties return all equally eligible candidates. If no positions are valid,
  all matching members are candidates. The agent chooses one returned candidate
  without another question. Board/list/view-specific selection is unsupported.
- **Azure:** a selected team's backlog level and its configured manual rank.
  Missing ranks or a tie at the top stay pending; additional views or filters
  are unsupported.

Empty piles, incomplete reads, access failures, and cancellation cause no import.
An unsupported highest-priority item needs your decision; the selector never
silently chooses another pile or a lower-priority item. After selection, it uses
the same import workflow as `/from-backlog` exactly once, which reports the item
loaded, and starts no assessment or work.

## Capture or update work

`/to-backlog` drafts one outcome-focused title and description from the current
agreement, not the transcript. New descriptions use **Problem**, **Goal**,
**Scope**, **Non-goals**, **Open questions**, and **Maturity**, with optional edge
cases, implementation notes, decisions, and research leads. Unconfirmed proposals
stay in Open questions. Maturity describes agreement, not implementation status.

When the conversation starts from an existing issue/work item—whether imported
or directly referenced—the skill updates that origin rather than creating a
replacement. Later reference links do not change the target. Updates preserve
unrelated description text and existing identifiers; they do not change state,
comments, labels, or Project membership. Assignment remains unchanged except
for explicitly requested authenticated-user assignment on ordinary Azure Boards
publication, as described below.

For creation, explicit destination fields take precedence over the project's
`backlog.*` settings in [`.sai/settings.jsonc`](project-settings.md), then Git
remotes. Git hosting does not override an explicit backlog provider. For example:

```json
{"provider":"github","repository":"owner/repo","project":"https://github.com/orgs/board-owner/projects/1"}
```

On GitHub the Project is optional. Without an explicit Project, a repository with
no writable Project creates the issue without one; with several, the proposal
offers a "no Project" choice next to them. Request no Project explicitly with
`"project":"none"`, which overrides `backlog.project`; that setting does not accept
`none`. The proposal shows when the issue will have no Project.

GitLab uses its project address as `repository`. Azure can use `provider:
"azuredevops"`, an HTTPS Services `organization` URL, and a team `project` name;
the work-item type is selected per invocation, not stored as a default. Required
project fields that the workflow cannot supply block creation; project rules
are not bypassed.

Ordinary Azure Boards creation and updates also link the intended parent PBI
when its URL or ID is known in context. Sprint changes and authenticated-user
assignment each require an explicit request; a request for the current sprint
is resolved for the selected Azure team. Approval includes every planning change.
Content is published first, then the approved planning fields. After a partial
result, recovery verifies the existing item and offers an exact continuation for
pending planning changes, requiring explicit approval without recreating content.

Before publication, you see the exact destination and full outgoing content and
can confirm, edit, or cancel; Azure Boards asks "Apply this exact work-item
content and these planning changes?". Azure Boards work items are created in Markdown
format and receive your Markdown (a change document included) as written; raw HTML outside code blocks is
rejected before approval. An update follows the format of the work item itself:
a Markdown item receives Markdown, and an existing HTML item keeps receiving HTML
through the converter, which blocks unsupported forms. A title-only update
preserves the existing description. Changed update baselines require a new review
and approval.

Keep the local receipt and item link when publication is partial or uncertain.
Recovery verifies existing outcomes and never recreates an item automatically.
For GitHub, a created issue with failed Project insertion is retained, and only
the pending insertion may be retried. An issue created without a Project has no
insertion step to retry. Linux publication uses a private temporary
directory; receipts contain the approved content and should be kept private.

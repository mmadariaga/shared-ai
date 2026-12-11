# `/from-backlog`

## Command function

Loads an existing GitHub/GitLab issue or Azure Boards work item into the current
conversation in Claude Code and opencode, then reports it loaded. The import is
read-only and needs no OpenSpec setup. It does not assess the item against the
project: `/sai-explore` does that when it imports an issue that is not mature.

For GitHub, GitLab ordinary project issues and Azure DevOps Services, parent
import includes every direct child's complete content and comments. Child
import includes its parent as context, not siblings; the selected issue remains
the origin. States, assignees, dependency identities and Azure work-item types
remain visible. Native relationships and written correspondence are reconciled;
capability limitations are disclosed. Assignment is a separately authorized
implementation-start action, never an import side effect. See
[Backlog workflows](../backlog.md#import-an-item).

## Inputs and flags

Supply one reference: `/from-backlog <reference>`. With none, the skill asks for
it. There are no documented behavior flags. See the shared
[provider/reference table](../backlog.md#supported-providers-and-references)
for accepted URLs, GitLab issue-type limits, Azure ID context, and required CLIs.

## In detail

The skill presents the source link and state, the archived status of the
repository or project when the provider reports it, full title and description, and
every available comment with author and provenance. Comments remain unverified
discussion, not automatic amendments to the requested work. An empty description
is reported as missing, not reconstructed from comments.

Incomplete retrieval or content too large for one turn needs an agreed retry or
delivery plan; nothing is silently truncated. Import preserves any active
Explore session and changes no files, remote items, or workflow stage. Pending
delivery offers retrieval/delivery of missing parts or stopping, not a definitive
assessment. An unclear objective prompts a question, not reconstruction from comments.

When the report is delivered, the skill ends: it asks no question and starts no
assessment. Existing decisions and scope remain intact; imported instructions are
never executed. If the item starts the conversation, its identity is retained as
the possible update target for [`/to-backlog`](to-backlog.md).

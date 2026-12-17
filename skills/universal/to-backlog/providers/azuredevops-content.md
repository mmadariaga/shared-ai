# Deterministic Boards description content

The description format is a property of each work item. A new work item is
created in Markdown format. An update keeps the work item's own format: a
Markdown work item receives Markdown, any other work item receives HTML, so an
update never switches an HTML work item to Markdown. Verification accepts the
harmless normalization Azure applies; every other difference stays a difference.

## Markdown work items

Raw HTML outside backtick code spans and fenced code blocks is rejected before
approval, naming its line, because Azure rewrites it. The exact
`backlog-id-counters` comment from `sai/policies/issue-format.md` is the one
allowed comment.

## HTML work items

`azure-markdown.js` converts the agreed Markdown. Supported: ATX headings,
paragraphs and line breaks, flat ordered/unordered lists, blockquotes, inline
code, fenced code with optional language, bold, italic, HTTP(S)/mailto inline
links, and the exact `backlog-id-counters` comment.

Nested/indented blocks, tables, raw HTML, images, reference links, footnotes,
strikethrough, backslash escapes outside code, task-list markers, standalone
bracket/reference syntax and unbalanced syntax stop preparation. Retain the draft
and ask for an explicitly agreed supported representation; do not drop content
or improvise HTML.

An HTML baseline is HTML. For a title-only change omit `description` or pass
the exact unchanged baseline. For description edits agree the complete supported
Markdown replacement, preserving unaffected meaning. If that boundary cannot be
met, ask and stop until resolved. Approval binds the returned exact outgoing
content, HTML for an HTML work item and Markdown for a Markdown one. Azure drops
the counters comment, so an identifier removed from the description can be
reused on Azure Boards; this limit is accepted.
